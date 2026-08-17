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

// Drag-to-dismiss for a bottom sheet: a downward drag from a top-scrolled body
// moves it, and a release past distance or velocity closes it.
export function useSheetDragDismiss({ scrollRef, isOpen, onDismiss }: Options) {
    const [dragY, setDragY] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    // State, not a ref: Ark portals the sheet a commit after it opens, so an effect
    // reading a useRef finds null and never reruns.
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

    // Ark composes a new ref every render, so only a real node counts — reacting to
    // the null tore the listeners off mid-gesture.
    const setSheetRef = useCallback((node: HTMLElement | null) => {
        if (node) setSheetNode((current) => (current === node ? current : node));
    }, []);

    // The offset survives until the sheet returns, adjusted in render: an effect would
    // paint the stale value for a frame first.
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

        // Otherwise the drag selects text, and pressing that selection starts a native
        // drag, which fires pointercancel and kills the sheet.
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
            // Mouse only: capturing a touch pointer mid-negotiation makes Android fire
            // pointercancel. A touch pointer stays on its target anyway.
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

        // Hold where the finger left it: zeroing dragY snapped the sheet back to full
        // height for a frame before closing.
        active.current = false;
        dragging.current = false;
        velocity.current = 0;
        setIsDragging(false);
        onDismiss();
    }, [onDismiss, reset]);

    // React attaches touchmove passively, so preventDefault needs a non-passive
    // listener, claimed on the first move before cancelable goes false.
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
