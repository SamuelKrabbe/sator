import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { StandardResponse } from '@/features/standards';
import { Provider } from '@/components/ui/provider';
import { toaster } from '@/components/ui';
import { EventsContext, type SSEEvent } from '@/features/events';
import { LanguageProvider } from '@/i18n';
import { getPmsValues } from '@/features/standards/api';
import { StandardsSection } from './StandardsSection';

const { getStandardsMock, deleteStandardMock } = vi.hoisted(() => ({
    getStandardsMock: vi.fn(),
    deleteStandardMock: vi.fn(),
}));

vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
    getAllStandards: vi.fn(),
    createStandard: vi.fn(),
    updateStandard: vi.fn(),
    deleteStandard: deleteStandardMock,
    getPmsValues: vi.fn(),
    setPmsValue: vi.fn(),
    clearPmsValue: vi.fn(),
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

function renderSection() {
    return render(
        <Provider>
            <LanguageProvider>
                <StandardsSection brandId="brand-1" />
            </LanguageProvider>
        </Provider>,
    );
}

function sseEvent(id: number): SSEEvent {
    return {
        id,
        type: 'updated',
        entity: 'brand_standards',
        created_by: 'user-2',
        created_at: '2026-01-01T00:00:00Z',
    };
}

function sectionWithEvent(lastEvent: SSEEvent | null) {
    return (
        <Provider>
            <LanguageProvider>
                <EventsContext.Provider value={{ lastEvent, error: null }}>
                    <StandardsSection brandId="brand-1" />
                </EventsContext.Provider>
            </LanguageProvider>
        </Provider>
    );
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe('StandardsSection', () => {
    it('renders the empty-state prompt when there are no standards', async () => {
        getStandardsMock.mockResolvedValue([]);
        renderSection();

        expect(
            await screen.findByText('This brand has no standards yet. Add at least one.'),
        ).toBeInTheDocument();
    });

    it('offers to add the first standard from the empty state', async () => {
        getStandardsMock.mockResolvedValue([]);
        renderSection();

        await userEvent.setup().click(await screen.findByRole('button', { name: 'Add standard' }));

        expect(await screen.findByRole('dialog')).toBeInTheDocument();
    });

    it('opens a standard\'s PMS values from its row without another fetch', async () => {
        const getPms = vi.mocked(getPmsValues);
        getPms.mockResolvedValue([]);
        getStandardsMock.mockResolvedValue([standard()]);
        renderSection();

        await userEvent.setup().click(await screen.findByRole('button', { name: 'Padrão A' }));

        expect(await screen.findByRole('dialog')).toBeInTheDocument();
        await waitFor(() => expect(getPms).toHaveBeenCalledWith('standard-1'));
        expect(getStandardsMock).toHaveBeenCalledTimes(1);
    });

    it('renders the shared-with badge when a standard has shared_with entries', async () => {
        getStandardsMock.mockResolvedValue([
            standard({ shared_with: [{ brand_id: 'brand-2', brand_name: 'Other Brand' }] }),
        ]);
        renderSection();

        await screen.findByText('Padrão A');
        expect(screen.getByText('Shared with Other Brand')).toBeInTheDocument();
    });

    // Uma edição em massa em outro lugar dispara um evento por linha; o throttle compartilhado roda um refetch, não um por evento.
    it('coalesces a burst of brand_standards events into one refetch', async () => {
        getStandardsMock.mockResolvedValue([standard()]);
        const { rerender } = render(sectionWithEvent(null));
        await screen.findByText('Padrão A');
        expect(getStandardsMock).toHaveBeenCalledTimes(1);

        rerender(sectionWithEvent(sseEvent(1)));
        await waitFor(() => expect(getStandardsMock).toHaveBeenCalledTimes(2));
        rerender(sectionWithEvent(sseEvent(2)));
        rerender(sectionWithEvent(sseEvent(3)));

        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(getStandardsMock).toHaveBeenCalledTimes(2);
        await waitFor(() => expect(getStandardsMock).toHaveBeenCalledTimes(3), { timeout: 2000 });
    });
});

describe('StandardsSection delete', () => {
    it('toasts that the standard was removed once the API accepts the delete', async () => {
        const create = vi.spyOn(toaster, 'create').mockImplementation(() => '');
        getStandardsMock.mockResolvedValue([standard()]);
        deleteStandardMock.mockResolvedValue(undefined);
        renderSection();

        await screen.findByText('Padrão A');
        const user = userEvent.setup();
        await user.click(screen.getByRole('button', { name: 'More actions' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Delete standard' }));
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));

        await waitFor(() => expect(deleteStandardMock).toHaveBeenCalledWith('standard-1'));
        await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Standard deleted', type: 'success' })));
        create.mockRestore();
    });
});
