import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { StandardResponse, PmsValueResponse } from '@/features/standards';
import { Provider } from '@/components/ui/provider';
import { EventsContext, type SSEEvent } from '@/features/events';
import { LanguageProvider, LANGUAGE_STORAGE_KEY } from '@/i18n';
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
    // Uma reversão silenciosa escondia o erro de digitação: a entrada fica, sinalizada, até corrigir ou Escape.
    it.each([['-3'], ['abc']])('keeps %s with an inline error and writes nothing', async (typed) => {
        getPmsValuesMock.mockResolvedValue([pmsValue({ pms: 250 })]);
        renderGrid(standard());

        const input = await screen.findByRole('textbox', { name: 'TSW for Xaraes' });
        fireEvent.change(input, { target: { value: typed } });
        fireEvent.blur(input);

        expect(await screen.findByText('Enter a number above zero.')).toBeInTheDocument();
        expect(input).toHaveValue(typed);
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(setPmsValueMock).not.toHaveBeenCalled();
        expect(clearPmsValueMock).not.toHaveBeenCalled();
    });

    it('restores the saved value on Escape', async () => {
        getPmsValuesMock.mockResolvedValue([pmsValue({ pms: 250 })]);
        renderGrid(standard());

        const input = await screen.findByRole('textbox', { name: 'TSW for Xaraes' });
        fireEvent.change(input, { target: { value: 'abc' } });
        fireEvent.blur(input);
        await screen.findByText('Enter a number above zero.');
        fireEvent.keyDown(input, { key: 'Escape' });

        expect(input).toHaveValue('250');
        expect(screen.queryByText('Enter a number above zero.')).not.toBeInTheDocument();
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
        // Mesmo número, outro texto: ainda sem gravação, e o rascunho volta.
        fireEvent.change(set, { target: { value: '250,0' } });
        fireEvent.blur(set);

        await waitFor(() => expect(screen.getByDisplayValue('250')).toBeInTheDocument());
        expect(setPmsValueMock).not.toHaveBeenCalled();
        expect(clearPmsValueMock).not.toHaveBeenCalled();
    });

    it('sends one write when Enter is followed by a blur mid-save', async () => {
        getPmsValuesMock.mockResolvedValue([pmsValue({ pms: 250 })]);
        setPmsValueMock.mockReturnValue(new Promise(() => {}));
        renderGrid(standard());

        const input = await screen.findByDisplayValue('250');
        fireEvent.change(input, { target: { value: '300' } });
        fireEvent.keyDown(input, { key: 'Enter' });
        fireEvent.blur(input);

        await waitFor(() => expect(setPmsValueMock).toHaveBeenCalledTimes(1));
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(setPmsValueMock).toHaveBeenCalledTimes(1);
    });

    // Decimal pt-BR precisa ser aceito, não lido como limpeza ou reversão por inválido.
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

// "2.5" se lê como dois mil e quinhentos em pt-BR; o grid precisa ecoar o que foi digitado.
it('shows a stored decimal with a comma in Portuguese', async () => {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'pt');
    getPmsValuesMock.mockResolvedValue([pmsValue({ pms: 19.027 })]);
    renderGrid(standard());

    expect(await screen.findByRole('textbox', { name: 'PMS de Xaraes' })).toHaveValue('19,027');
    window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
});

// Cobre a falha de sincronização ao vivo: o grid buscava uma vez ao abrir, então uma edição de
// outro grid no mesmo padrão compartilhado ficava velha até reabrir.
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
    // A API recusa em vez de arredondar, então a linha precisa dizer qual limite foi atingido.
    it.each([
        ['pms_too_precise', '1,2345', 'TSW takes at most three decimal places.'],
        ['pms_out_of_range', '12000000', 'TSW must be below 10,000,000.'],
    ])('names the %s limit under the field', async (code, typed, message) => {
        getPmsValuesMock.mockResolvedValue([pmsValue({ pms: 250 })]);
        setPmsValueMock.mockRejectedValue(new ApiError('rejected', 400, code));
        renderGrid(standard());

        const input = await screen.findByRole('textbox', { name: 'TSW for Xaraes' });
        fireEvent.change(input, { target: { value: typed } });
        fireEvent.blur(input);

        expect(await screen.findByText(message)).toBeInTheDocument();
        expect(input).toHaveValue(typed);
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
