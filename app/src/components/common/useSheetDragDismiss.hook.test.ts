import { act, renderHook } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useSheetDragDismiss } from './useSheetDragDismiss';

// O sheet é portalizado, então o elemento existe um commit depois de o hook rodar;
// estes testes cobrem o que esse timing quebrou.

function setup() {
    const scrollRef = createRef<HTMLElement>() as { current: HTMLElement | null };
    const scroller = document.createElement('div');
    Object.defineProperty(scroller, 'scrollTop', { value: 0, writable: true });
    scrollRef.current = scroller;

    const onDismiss = vi.fn();
    const view = renderHook(({ isOpen }) => useSheetDragDismiss({ scrollRef, isOpen, onDismiss }), {
        initialProps: { isOpen: true },
    });
    return { view, onDismiss, scroller };
}

function touch(el: HTMLElement, type: 'touchstart' | 'touchmove', clientY: number) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'touches', { value: [{ clientY }] });
    el.dispatchEvent(event);
    return event;
}

describe('useSheetDragDismiss', () => {
    it('claims a downward touch on a sheet element attached after the first render', () => {
        const { view } = setup();

        // Exatamente o que o Ark faz: o nó aparece num commit posterior.
        const sheet = document.createElement('div');
        document.body.appendChild(sheet);
        act(() => view.result.current.sheetRef(sheet));

        touch(sheet, 'touchstart', 500);
        const moved = touch(sheet, 'touchmove', 540);

        // Sem reivindicar, o navegador rola ou faz pull to refresh.
        expect(moved.defaultPrevented).toBe(true);
    });

    it('leaves an upward touch to the scroller', () => {
        const { view } = setup();
        const sheet = document.createElement('div');
        document.body.appendChild(sheet);
        act(() => view.result.current.sheetRef(sheet));

        touch(sheet, 'touchstart', 500);
        expect(touch(sheet, 'touchmove', 460).defaultPrevented).toBe(false);
    });

    it('leaves a downward touch alone while the body still has content above', () => {
        const { view, scroller } = setup();
        (scroller as unknown as { scrollTop: number }).scrollTop = 120;
        const sheet = document.createElement('div');
        document.body.appendChild(sheet);
        act(() => view.result.current.sheetRef(sheet));

        touch(sheet, 'touchstart', 500);
        expect(touch(sheet, 'touchmove', 540).defaultPrevented).toBe(false);
    });

    it('holds the sheet where the finger left it while it closes', () => {
        const { view, onDismiss } = setup();
        const sheet = document.createElement('div');
        document.body.appendChild(sheet);
        act(() => view.result.current.sheetRef(sheet));

        act(() => {
            view.result.current.dragHandlers.onPointerDown(pointer(sheet, 100));
            view.result.current.dragHandlers.onPointerMove(pointer(sheet, 400));
            view.result.current.dragHandlers.onPointerUp(pointer(sheet, 400));
        });

        expect(onDismiss).toHaveBeenCalled();
        // Zerar aqui fazia o sheet voltar à altura total por um frame antes da animação de
        // fechar.
        expect(view.result.current.dragY).toBe(300);
        expect(view.result.current.isDragging).toBe(false);
    });

    it('drops the held offset when the sheet comes back open', () => {
        const { view } = setup();
        const sheet = document.createElement('div');
        document.body.appendChild(sheet);
        act(() => view.result.current.sheetRef(sheet));

        act(() => {
            view.result.current.dragHandlers.onPointerDown(pointer(sheet, 100));
            view.result.current.dragHandlers.onPointerMove(pointer(sheet, 400));
            view.result.current.dragHandlers.onPointerUp(pointer(sheet, 400));
        });

        view.rerender({ isOpen: false });
        expect(view.result.current.dragY).toBe(300);

        view.rerender({ isOpen: true });
        expect(view.result.current.dragY).toBe(0);
    });

    it('survives the ref being detached and reattached mid-drag', () => {
        const { view } = setup();
        const sheet = document.createElement('div');
        document.body.appendChild(sheet);
        act(() => view.result.current.sheetRef(sheet));

        act(() => {
            view.result.current.dragHandlers.onPointerDown(pointer(sheet, 100));
            view.result.current.dragHandlers.onPointerMove(pointer(sheet, 200));
        });
        expect(view.result.current.dragY).toBe(100);

        // O Ark compõe um ref novo a cada render; reagir ao detach zerava o offset a cada
        // pointermove e o sheet nunca se movia.
        act(() => {
            view.result.current.sheetRef(null);
            view.result.current.sheetRef(sheet);
        });
        expect(view.result.current.dragY).toBe(100);
    });
});

// O jsdom não tem PointerEvent, e o hook só lê estes campos.
function pointer(target: HTMLElement, clientY: number) {
    Object.defineProperty(target, 'getBoundingClientRect', {
        configurable: true,
        value: () => ({ height: 800 }) as DOMRect,
    });
    return {
        clientY,
        pointerId: 1,
        pointerType: 'touch',
        timeStamp: clientY,
        target,
        currentTarget: target,
        preventDefault: () => { },
    } as unknown as React.PointerEvent<HTMLElement>;
}
