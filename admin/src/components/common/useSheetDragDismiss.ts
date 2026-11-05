import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

/** Movimento a partir do qual um arrasto para baixo é gesto, não toque. */
const SLOP_PX = 6;
/** Fração da altura do sheet que um arrasto precisa cobrir para fechar só pela distância. */
const DISMISS_FRACTION = 0.25;
/** px/ms: um flick rápido fecha bem antes de cobrir um quarto do sheet. */
const FLING_VELOCITY = 0.5;
/** Um fling ainda tem de ser um arrasto deliberado, não um tremor. */
const FLING_MIN_PX = 24;

const INTERACTIVE = 'button, a, input, select, textarea, [role="button"]';

export function shouldDismiss(dragY: number, velocity: number, sheetHeight: number): boolean {
    if (dragY >= sheetHeight * DISMISS_FRACTION) return true;
    return velocity >= FLING_VELOCITY && dragY >= FLING_MIN_PX;
}

interface Options {
    /** O corpo rolável do sheet: o arrasto só assume com ele no topo. */
    scrollRef: RefObject<HTMLElement | null>;
    /** Comanda o reset: um offset mantido aberto é zerado quando o sheet reabre. */
    isOpen: boolean;
    onDismiss: () => void;
}

/** Arrastar para fechar: um arrasto para baixo com o corpo no topo move o sheet, e
 * soltar além da distância ou da velocidade o fecha. */
export function useSheetDragDismiss({ scrollRef, isOpen, onDismiss }: Options) {
    const [dragY, setDragY] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    // Estado, não ref: o Ark portaliza o sheet um commit depois de abrir, e um effect
    // lendo um useRef acha null e nunca roda de novo.
    const [sheetNode, setSheetNode] = useState<HTMLElement | null>(null);

    // O controle do gesto fica em refs, não estado: muda a cada pointermove e nunca pode
    // agendar um render próprio.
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

    // O Ark compõe um ref novo a cada render, então só um nó real conta; reagir ao null
    // arrancava os listeners no meio do gesto.
    const setSheetRef = useCallback((node: HTMLElement | null) => {
        if (node) setSheetNode((current) => (current === node ? current : node));
    }, []);

    // O offset sobrevive até o sheet voltar, ajustado no render: um effect pintaria o
    // valor velho por um frame antes.
    const [wasOpen, setWasOpen] = useState(isOpen);
    if (wasOpen !== isOpen) {
        setWasOpen(isOpen);
        if (isOpen) {
            setDragY(0);
            setIsDragging(false);
        }
    }

    const onPointerDown = useCallback((e: ReactPointerEvent<HTMLElement>) => {
        // Um segundo dedo no meio do arrasto redirecionaria o gesto.
        if (active.current) return;
        // Botões e links cuidam do próprio ponteiro, e o preventDefault abaixo lhes
        // custaria o foco.
        if ((e.target as HTMLElement).closest?.(INTERACTIVE)) return;

        // Senão o arrasto seleciona texto, e pressionar a seleção inicia um drag nativo, que
        // dispara pointercancel e mata o sheet.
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
            // Movimentos para cima, e para baixo enquanto ainda há conteúdo para rolar de volta,
            // são do scroller.
            if (dy <= SLOP_PX) return;
            if ((scrollRef.current?.scrollTop ?? 0) > 0) {
                active.current = false;
                return;
            }
            dragging.current = true;
            setIsDragging(true);
            // Só mouse: capturar um ponteiro de toque no meio da negociação faz o Android disparar
            // pointercancel. Um ponteiro de toque fica no alvo de qualquer forma.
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

        // Fica onde o dedo deixou: zerar dragY fazia o sheet voltar à altura total por um
        // frame antes de fechar.
        active.current = false;
        dragging.current = false;
        velocity.current = 0;
        setIsDragging(false);
        onDismiss();
    }, [onDismiss, reset]);

    // O React liga touchmove como passivo, então o preventDefault precisa de um listener
    // não passivo, tomado no primeiro movimento antes de cancelable virar false.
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
        /** Ligue ao próprio elemento do sheet, no lugar de um ref. */
        sheetRef: setSheetRef,
        dragHandlers: {
            onPointerDown,
            onPointerMove,
            onPointerUp,
            onPointerCancel: reset,
        },
    };
}
