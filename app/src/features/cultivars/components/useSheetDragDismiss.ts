import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

/** Movement before a downward drag is treated as a gesture rather than a tap. */
const SLOP_PX = 6;
/** Fraction of the sheet's height a drag must cover to dismiss on distance alone. */
const DISMISS_FRACTION = 0.25;
/** px/ms — a fast flick dismisses well before it covers a quarter of the sheet. */
const FLING_VELOCITY = 0.5;
/** A fling still has to be a deliberate drag, not a twitch. */
const FLING_MIN_PX = 24;

const INTERACTIVE = 'button, a, input, select, textarea, [role="button"]';

export function shouldDismiss(dragY: number, velocity: number, sheetHeight: number): boolean {
    if (dragY >= sheetHeight * DISMISS_FRACTION) return true;
    return velocity >= FLING_VELOCITY && dragY >= FLING_MIN_PX;
}

interface Options {
    /** The sheet's scrollable body: the drag only takes over once it's at the top. */
    scrollRef: RefObject<HTMLElement | null>;
    /** Drives the reset: a held-open offset is cleared as the sheet reopens. */
    isOpen: boolean;
    onDismiss: () => void;
}

/**
 * Drag-to-dismiss for a bottom sheet. A downward drag that starts while the
 * body is already scrolled to the top stops being a scroll and starts moving
 * the sheet; releasing past a distance or velocity threshold closes it, and
 * anything short of that springs back.
 */
export function useSheetDragDismiss({ scrollRef, isOpen, onDismiss }: Options) {
    const [dragY, setDragY] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    // State, not a ref: Ark portals the sheet a commit after it opens, so an
    // effect reading a plain useRef finds null and never runs again — which
    // left the touch listeners below unattached and the drag losing every
    // gesture that started over the scrollable body.
    const [sheetNode, setSheetNode] = useState<HTMLElement | null>(null);

    // Gesture bookkeeping is refs, not state: it changes every pointermove and
    // must never schedule a render of its own.
    const startY = useRef(0);
    const lastY = useRef(0);
    const lastT = useRef(0);
    const velocity = useRef(0);
    const active = useRef(false);
    const dragging = useRef(false);

    const reset = useCallback(() => {
        active.current = false;
        dragging.current = false;
        velocity.current = 0;
        setIsDragging(false);
        setDragY(0);
    }, []);

    // Ark hands the sheet a freshly composed ref on every render, so React
    // detaches and reattaches it constantly — reacting to the null would have
    // torn the touch listeners off mid-gesture. Only a real new node counts;
    // listeners on the old one die with it.
    const setSheetRef = useCallback((node: HTMLElement | null) => {
        if (node) setSheetNode((current) => (current === node ? current : node));
    }, []);

    // Clearing the offset on release would undo the frozen position mid-close,
    // so it survives until the sheet comes back — adjusted during render rather
    // than in an effect, which would paint the stale offset for a frame first.
    const [wasOpen, setWasOpen] = useState(isOpen);
    if (wasOpen !== isOpen) {
        setWasOpen(isOpen);
        if (isOpen) {
            setDragY(0);
            setIsDragging(false);
        }
    }

    const onPointerDown = useCallback((e: ReactPointerEvent<HTMLElement>) => {
        // A second finger mid-drag would otherwise retarget the gesture.
        if (active.current) return;
        // Buttons and links own their own pointer, and the preventDefault
        // below would cost them focus.
        if ((e.target as HTMLElement).closest?.(INTERACTIVE)) return;

        // Without this a drag selects the text it passes over, and the next
        // press on that selection starts a native drag — which makes the
        // browser fire pointercancel and the sheet stops responding at all.
        if (e.pointerType === 'mouse') {
            e.preventDefault();
            window.getSelection?.()?.removeAllRanges();
        }

        active.current = true;
        dragging.current = false;
        startY.current = e.clientY;
        lastY.current = e.clientY;
        lastT.current = e.timeStamp;
        velocity.current = 0;
    }, []);

    const onPointerMove = useCallback((e: ReactPointerEvent<HTMLElement>) => {
        if (!active.current) return;

        const dy = e.clientY - startY.current;

        if (!dragging.current) {
            // Upward moves, and downward ones while there is still content to
            // scroll back through, belong to the scroller.
            if (dy <= SLOP_PX) return;
            if ((scrollRef.current?.scrollTop ?? 0) > 0) {
                active.current = false;
                return;
            }
            dragging.current = true;
            setIsDragging(true);
            // Capture only for mouse. Capturing a touch pointer while the
            // browser is still deciding who owns the gesture makes Android
            // resolve it against us and fire pointercancel — the sheet moved a
            // few pixels and snapped back. A touch pointer stays on its target
            // for the life of the gesture anyway.
            if (e.pointerType === 'mouse') {
                e.currentTarget.setPointerCapture?.(e.pointerId);
            }
        }

        const dt = e.timeStamp - lastT.current;
        if (dt > 0) velocity.current = (e.clientY - lastY.current) / dt;
        lastY.current = e.clientY;
        lastT.current = e.timeStamp;

        setDragY(Math.max(0, dy));
    }, [scrollRef]);

    const onPointerUp = useCallback((e: ReactPointerEvent<HTMLElement>) => {
        if (!dragging.current) {
            reset();
            return;
        }
        const height = e.currentTarget.getBoundingClientRect().height || window.innerHeight;
        const dismiss = shouldDismiss(Math.max(0, e.clientY - startY.current), velocity.current, height);

        if (!dismiss) {
            reset();
            return;
        }

        // Hold the sheet where the finger left it and let the close animation
        // carry on from there. Zeroing dragY first snapped it back up to full
        // height for a frame before it closed.
        active.current = false;
        dragging.current = false;
        velocity.current = 0;
        setIsDragging(false);
        onDismiss();
    }, [onDismiss, reset]);

    // React attaches touchmove passively, so a preventDefault inside a React
    // handler is a no-op and the browser claims the gesture — for overscroll,
    // or on Android for pull-to-refresh — and cancels the pointer. A
    // non-passive listener is the only way to hold onto the drag on touch.
    //
    // It has to claim the gesture on the *first* move, before the slop
    // threshold that starts the visible drag: the browser decides who owns a
    // touch gesture from its opening move, and every later touchmove arrives
    // with cancelable already false.
    useEffect(() => {
        const el = sheetNode;
        if (!el) return;

        let touchStartY = 0;

        const onTouchStart = (e: TouchEvent) => {
            touchStartY = e.touches[0]?.clientY ?? 0;
        };

        const onTouchMove = (e: TouchEvent) => {
            if (!e.cancelable) return;
            if (dragging.current) {
                e.preventDefault();
                return;
            }
            const dy = (e.touches[0]?.clientY ?? 0) - touchStartY;
            if (dy > 0 && (scrollRef.current?.scrollTop ?? 0) <= 0) e.preventDefault();
        };

        el.addEventListener('touchstart', onTouchStart, { passive: true });
        el.addEventListener('touchmove', onTouchMove, { passive: false });
        return () => {
            el.removeEventListener('touchstart', onTouchStart);
            el.removeEventListener('touchmove', onTouchMove);
        };
    }, [sheetNode, scrollRef]);

    return {
        dragY,
        isDragging,
        /** Attach to the sheet element itself, in place of a ref. */
        sheetRef: setSheetRef,
        dragHandlers: {
            onPointerDown,
            onPointerMove,
            onPointerUp,
            onPointerCancel: reset,
        },
    };
}
