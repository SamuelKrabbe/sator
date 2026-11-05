import { describe, expect, it } from 'vitest';
import { shouldDismiss } from './useSheetDragDismiss';

const SHEET_HEIGHT = 800;

describe('shouldDismiss', () => {
    it('dismisses once the drag covers a quarter of the sheet', () => {
        expect(shouldDismiss(200, 0, SHEET_HEIGHT)).toBe(true);
    });

    it('keeps the sheet open for a short slow drag', () => {
        expect(shouldDismiss(60, 0.1, SHEET_HEIGHT)).toBe(false);
    });

    it('dismisses on a fast flick that never covers the distance', () => {
        expect(shouldDismiss(40, 1.2, SHEET_HEIGHT)).toBe(true);
    });

    it('ignores a fast twitch too small to be a deliberate drag', () => {
        expect(shouldDismiss(10, 2, SHEET_HEIGHT)).toBe(false);
    });

    // Um sheet curto não pode exigir o mesmo deslocamento absoluto de um alto.
    it('scales the distance threshold with the sheet height', () => {
        expect(shouldDismiss(120, 0, 400)).toBe(true);
        expect(shouldDismiss(120, 0, 1200)).toBe(false);
    });
});
