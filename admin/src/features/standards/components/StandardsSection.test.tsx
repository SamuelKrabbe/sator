import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import type { StandardResponse } from '@/features/standards';
import { Provider } from '@/components/ui/provider';
import { EventsContext, type SSEEvent } from '@/features/events';
import { LanguageProvider } from '@/i18n';
import { StandardsSection } from './StandardsSection';

const { getStandardsMock } = vi.hoisted(() => ({
    getStandardsMock: vi.fn(),
}));

vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
    getAllStandards: vi.fn(),
    createStandard: vi.fn(),
    updateStandard: vi.fn(),
    deleteStandard: vi.fn(),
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

    it('renders the shared-with badge when a standard has shared_with entries', async () => {
        getStandardsMock.mockResolvedValue([
            standard({ shared_with: [{ brand_id: 'brand-2', brand_name: 'Other Brand' }] }),
        ]);
        renderSection();

        await screen.findByText('Padrão A');
        expect(screen.getByText('Shared with Other Brand')).toBeInTheDocument();
    });

    // A bulk edit elsewhere fires one event per row; the shared throttle runs one refetch, not one each.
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
