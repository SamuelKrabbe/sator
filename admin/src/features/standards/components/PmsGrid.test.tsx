import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { StandardResponse, PmsValueResponse } from '@/features/standards';
import { Provider } from '@/components/ui/provider';
import { EventsContext, type SSEEvent } from '@/features/events';
import { LanguageProvider } from '@/i18n';
import { PmsGrid } from './PmsGrid';
import { toaster } from '@/components/ui';
import { ApiError } from '@/lib/api';

const {
    getPmsValuesMock,
    setPmsValueMock,
    clearPmsValueMock,
    updateStandardMock,
} = vi.hoisted(() => ({
    getPmsValuesMock: vi.fn(),
    setPmsValueMock: vi.fn(),
    clearPmsValueMock: vi.fn(),
    updateStandardMock: vi.fn(),
}));

vi.mock('@/features/standards/api', () => ({
    getStandards: vi.fn(),
    getAllStandards: vi.fn(),
    createStandard: vi.fn(),
    updateStandard: updateStandardMock,
    deleteStandard: vi.fn(),
    getPmsValues: getPmsValuesMock,
    setPmsValue: setPmsValueMock,
    clearPmsValue: clearPmsValueMock,
}));

function standard(overrides: Partial<StandardResponse> = {}): StandardResponse {
    return {
        id: 'standard-1',
        brand_id: 'brand-1',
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

function renderGrid(std: StandardResponse | null, onDetached?: (s: StandardResponse) => void) {
    return render(
        <Provider>
            <LanguageProvider>
                <PmsGrid standard={std} onClose={() => {}} onDetached={onDetached} />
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

    // Guards type="number", whose sanitization blanked a pt-BR comma to "" —
    // indistinguishable from clearing, so it deleted the value instead of erroring.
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

    it('does not write when the input is blurred without a change', async () => {
        getPmsValuesMock.mockResolvedValue([
            pmsValue({ cultivar_id: 'cult-1', pms: 250 }),
            pmsValue({ cultivar_id: 'cult-2', cultivar_name: 'Mombaca', pms: null }),
        ]);
        renderGrid(standard());

        const set = await screen.findByDisplayValue('250');
        fireEvent.focus(set);
        fireEvent.blur(set);
        const unset = screen.getAllByRole('textbox')[1];
        fireEvent.focus(unset);
        fireEvent.blur(unset);
        // Same number, different text: still no write, and the draft snaps back.
        fireEvent.change(set, { target: { value: '250,0' } });
        fireEvent.blur(set);

        await waitFor(() => expect(screen.getByDisplayValue('250')).toBeInTheDocument());
        expect(setPmsValueMock).not.toHaveBeenCalled();
        expect(clearPmsValueMock).not.toHaveBeenCalled();
    });

    // pt-BR decimal input must be accepted, not read as a clear or an invalid revert.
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

// Guards the live-sync gap: the grid fetched once on open, so an edit from another
// grid on the same shared standard stayed stale until reopen.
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

describe('PmsGrid rejected values', () => {
    // The API refuses rather than rounds, so the toast must say which limit was hit.
    it.each([
        ['pms_too_precise', '1,2345', 'PMS accepts at most three decimal places.'],
        ['pms_out_of_range', '12000000', 'PMS must be below 10,000,000.'],
    ])('names the %s limit', async (code, typed, message) => {
        const create = vi.spyOn(toaster, 'create').mockImplementation(() => '');
        getPmsValuesMock.mockResolvedValue([pmsValue({ pms: 250 })]);
        setPmsValueMock.mockRejectedValue(new ApiError('rejected', 400, code));
        renderGrid(standard());

        const input = await screen.findByDisplayValue('250');
        fireEvent.change(input, { target: { value: typed } });
        fireEvent.blur(input);

        await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: message })));
        create.mockRestore();
    });
});

describe('PmsGrid make independent', () => {
    it('toasts that the standard is now independent', async () => {
        const create = vi.spyOn(toaster, 'create').mockImplementation(() => '');
        const shared = standard({ shared_with: [{ brand_id: 'brand-2', brand_name: 'Other Brand' }] });
        const detached = standard();
        getPmsValuesMock.mockResolvedValue([pmsValue()]);
        updateStandardMock.mockResolvedValue(detached);
        const onDetached = vi.fn();
        renderGrid(shared, onDetached);

        fireEvent.click(await screen.findByRole('button', { name: 'Make independent' }));

        await waitFor(() => expect(onDetached).toHaveBeenCalledWith(detached));
        expect(updateStandardMock).toHaveBeenCalledWith('standard-1', { detach: true });
        expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Standard is now independent', type: 'success' }));
        create.mockRestore();
    });
});
