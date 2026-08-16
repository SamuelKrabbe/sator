import { act, renderHook } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useSheetDragDismiss } from './useSheetDragDismiss';

/**
 * The sheet is portalled, so its element exists a commit after the hook first
 * runs — these cover what that timing broke, plus what a dismissing release
 * must leave on screen.
 */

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

        // Exactly what Ark does: the node shows up on a later commit.
        const sheet = document.createElement('div');
        document.body.appendChild(sheet);
        act(() => view.result.current.sheetRef(sheet));

        touch(sheet, 'touchstart', 500);
        const moved = touch(sheet, 'touchmove', 540);

        // Unclaimed, the browser scrolls or pulls to refresh instead.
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
        // Zeroing here snapped the sheet back to full height for a frame
        // before the close animation played.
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

        // Ark composes a new ref on every render, so React detaches and
        // reattaches on each of them. Reacting to that null reset the offset on
        // every pointermove and the sheet never moved at all.
        act(() => {
            view.result.current.sheetRef(null);
            view.result.current.sheetRef(sheet);
        });
        expect(view.result.current.dragY).toBe(100);
    });
});

// jsdom has no PointerEvent, and the hook only reads these fields.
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
