import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { StandardResponse, PmsValueResponse } from '@/features/standards';
import { Provider } from '@/components/ui/provider';
import { EventsContext, type SSEEvent } from '@/features/events';
import { LanguageProvider } from '@/i18n';
import { PmsGrid } from './PmsGrid';

const {
    getPmsValuesMock,
    setPmsValueMock,
    clearPmsValueMock,
} = vi.hoisted(() => ({
    getPmsValuesMock: vi.fn(),
    setPmsValueMock: vi.fn(),
    clearPmsValueMock: vi.fn(),
}));

vi.mock('@/features/standards/api', () => ({
    getStandards: vi.fn(),
    getAllStandards: vi.fn(),
    createStandard: vi.fn(),
    updateStandard: vi.fn(),
    deleteStandard: vi.fn(),
    getPmsValues: getPmsValuesMock,
    setPmsValue: setPmsValueMock,
    clearPmsValue: clearPmsValueMock,
}));

function standard(overrides: Partial<StandardResponse> = {}): StandardResponse {
    return {
        id: 'standard-1',
        partner_brand_id: 'brand-1',
        name: 'Padrão A',
        shared_with: [],
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        ...overrides,
    };
}

function pmsValue(overrides: Partial<PmsValueResponse> = {}): PmsValueResponse {
    return {
        cultivar_id: 'cult-1',
        cultivar_name: 'Xaraes',
        pms: 250,
        ...overrides,
    };
}

function renderGrid(std: StandardResponse | null) {
    return render(
        <Provider>
            <LanguageProvider>
                <PmsGrid standard={std} onClose={() => {}} />
            </LanguageProvider>
        </Provider>,
    );
}

function sseEvent(overrides: Partial<SSEEvent> = {}): SSEEvent {
    return {
        id: 1,
        type: "updated",
        entity: "brand_standards",
        created_by: "user-2",
        created_at: '2026-01-01T00:00:00Z',
        ...overrides,
    };
}

function renderGridWithEvents(std: StandardResponse | null, lastEvent: SSEEvent | null) {
    return render(
        <Provider>
            <LanguageProvider>
                <EventsContext.Provider value={{ lastEvent, error: null }}>
                    <PmsGrid standard={std} onClose={() => {}} />
                </EventsContext.Provider>
            </LanguageProvider>
        </Provider>,
    );
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe('PmsGrid invalid input handling', () => {
    it('reverts the input to the last known value and does not call the API when the entry is invalid', async () => {
        getPmsValuesMock.mockResolvedValue([pmsValue({ pms: 250 })]);
        renderGrid(standard());

        const input = await screen.findByDisplayValue('250');
        fireEvent.change(input, { target: { value: '-3' } });
        fireEvent.blur(input);

        await waitFor(() => expect(screen.getByDisplayValue('250')).toBeInTheDocument());
        expect(setPmsValueMock).not.toHaveBeenCalled();
        expect(clearPmsValueMock).not.toHaveBeenCalled();
    });

    // Regression for the final-review Finding 2 fix: the input used to be
    // type="number", whose DOM value-sanitization silently blanks .value for
    // any string the browser's number parser rejects (like a pt-BR decimal
    // comma) — reading back as "", indistinguishable from the user actually
    // clearing the field, which then deleted the value instead of erroring.
    it('reverts the input rather than clearing the value for a non-empty unparseable entry', async () => {
        getPmsValuesMock.mockResolvedValue([pmsValue({ pms: 250 })]);
        renderGrid(standard());

        const input = await screen.findByDisplayValue('250');
        fireEvent.change(input, { target: { value: 'abc' } });
        fireEvent.blur(input);

        await waitFor(() => expect(screen.getByDisplayValue('250')).toBeInTheDocument());
        expect(setPmsValueMock).not.toHaveBeenCalled();
        expect(clearPmsValueMock).not.toHaveBeenCalled();
    });
});

describe('PmsGrid valid commits', () => {
    it('calls setPmsValue for a valid positive number on blur', async () => {
        getPmsValuesMock.mockResolvedValue([pmsValue({ pms: 250 })]);
        setPmsValueMock.mockResolvedValue(undefined);
        renderGrid(standard());

        const input = await screen.findByDisplayValue('250');
        fireEvent.change(input, { target: { value: '300' } });
        fireEvent.blur(input);

        await waitFor(() =>
            expect(setPmsValueMock).toHaveBeenCalledWith('standard-1', 'cult-1', 300),
        );
    });

    it('calls clearPmsValue when the input is blurred blank', async () => {
        getPmsValuesMock.mockResolvedValue([pmsValue({ pms: 250 })]);
        clearPmsValueMock.mockResolvedValue(undefined);
        renderGrid(standard());

        const input = await screen.findByDisplayValue('250');
        fireEvent.change(input, { target: { value: '' } });
        fireEvent.blur(input);

        await waitFor(() =>
            expect(clearPmsValueMock).toHaveBeenCalledWith('standard-1', 'cult-1'),
        );
    });

    // Regression for the final-review Finding 2 fix: pt-BR decimal-comma
    // input must be accepted (via parseNumber), not treated as clear or as
    // an invalid revert — the app-side calculator already accepts this same
    // format (spvCalculations.test.ts asserts "9,5" works).
    it('accepts a comma-decimal value and commits the parsed number', async () => {
        getPmsValuesMock.mockResolvedValue([pmsValue({ pms: 250 })]);
        setPmsValueMock.mockResolvedValue(undefined);
        renderGrid(standard());

        const input = await screen.findByDisplayValue('250');
        fireEvent.change(input, { target: { value: '19,027' } });
        fireEvent.blur(input);

        await waitFor(() =>
            expect(setPmsValueMock).toHaveBeenCalledWith('standard-1', 'cult-1', 19.027),
        );
        expect(clearPmsValueMock).not.toHaveBeenCalled();
    });
});

// Regression for the PmsGrid live-sync gap tracked in
// docs/superpowers/2026-07-27-deferred-feature-requests.md item 4: the grid
// used to fetch once on open and never refetch, so a value edited from
// another open grid for the same shared standard stayed stale until closed
// and reopened.
describe('PmsGrid SSE live-sync', () => {
    it('refetches while open when a brand_standards event arrives', async () => {
        getPmsValuesMock.mockResolvedValueOnce([pmsValue({ pms: 250 })]);
        const { rerender } = renderGridWithEvents(standard(), null);

        await screen.findByDisplayValue('250');
        expect(getPmsValuesMock).toHaveBeenCalledTimes(1);

        getPmsValuesMock.mockResolvedValueOnce([pmsValue({ pms: 400 })]);
        rerender(
            <Provider>
                <LanguageProvider>
                    <EventsContext.Provider value={{ lastEvent: sseEvent(), error: null }}>
                        <PmsGrid standard={standard()} onClose={() => {}} />
                    </EventsContext.Provider>
                </LanguageProvider>
            </Provider>,
        );

        await waitFor(() => expect(getPmsValuesMock).toHaveBeenCalledTimes(2));
        await screen.findByDisplayValue('400');
    });

    it('ignores events for other entities', async () => {
        getPmsValuesMock.mockResolvedValueOnce([pmsValue({ pms: 250 })]);
        const { rerender } = renderGridWithEvents(standard(), null);

        await screen.findByDisplayValue('250');
        expect(getPmsValuesMock).toHaveBeenCalledTimes(1);

        rerender(
            <Provider>
                <LanguageProvider>
                    <EventsContext.Provider value={{ lastEvent: sseEvent({ entity: "cultivars" }), error: null }}>
                        <PmsGrid standard={standard()} onClose={() => {}} />
                    </EventsContext.Provider>
                </LanguageProvider>
            </Provider>,
        );

        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(getPmsValuesMock).toHaveBeenCalledTimes(1);
    });
});
