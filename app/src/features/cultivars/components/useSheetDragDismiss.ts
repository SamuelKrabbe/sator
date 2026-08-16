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
    /** The sheet itself — needs a non-passive touchmove listener React can't attach. */
    sheetRef: RefObject<HTMLElement | null>;
    onDismiss: () => void;
}

/**
 * Drag-to-dismiss for a bottom sheet. A downward drag that starts while the
 * body is already scrolled to the top stops being a scroll and starts moving
 * the sheet; releasing past a distance or velocity threshold closes it, and
 * anything short of that springs back.
 */
export function useSheetDragDismiss({ scrollRef, sheetRef, onDismiss }: Options) {
    const [dragY, setDragY] = useState(0);
    const [isDragging, setIsDragging] = useState(false);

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
        reset();
        if (dismiss) onDismiss();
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
        const el = sheetRef.current;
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
    }, [sheetRef, scrollRef]);

    return {
        dragY,
        isDragging,
        dragHandlers: {
            onPointerDown,
            onPointerMove,
            onPointerUp,
            onPointerCancel: reset,
        },
    };
}
