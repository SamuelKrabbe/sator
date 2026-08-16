import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { PartnerBrand } from '@/features/partners';
import { Provider } from '@/components/ui/provider';
import { LanguageProvider, LANGUAGE_STORAGE_KEY } from '@/i18n';
import { BrandAnalyticsDialog } from './BrandAnalyticsDialog';

const { getBrandLoginAnalyticsMock } = vi.hoisted(() => ({
    getBrandLoginAnalyticsMock: vi.fn(),
}));

vi.mock('@/features/partners/api', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    getBrandLoginAnalytics: getBrandLoginAnalyticsMock,
}));

function brand(overrides: Partial<PartnerBrand> = {}): PartnerBrand {
    return {
        id: 'brand-1',
        partner_id: 'partner-1',
        name: 'Nova Safra',
        logo_image_id: '',
        code: '1234',
        can_sell_brs: false,
        is_default_brs_brand: false,
        active_sessions: 2,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        ...overrides,
    };
}

function renderDialog(value: PartnerBrand | null) {
    return render(
        <Provider>
            <LanguageProvider>
                <BrandAnalyticsDialog brand={value} onClose={() => { }} />
            </LanguageProvider>
        </Provider>,
    );
}

const baseMatchMedia = window.matchMedia;

beforeEach(() => {
    vi.clearAllMocks();
    // setup.ts's stub reports every query as non-matching, which is the base
    // (phone) layout. The sm-and-up test swaps it, so put it back explicitly —
    // a leaked stub silently renders the table in the base-layout tests.
    window.matchMedia = baseMatchMedia;
    // A bare render() doesn't go through src/test/utils' harness, which is
    // what normally pins the language — without this the provider follows
    // jsdom's en-US navigator and the pt assertions below never match.
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'pt');
});

describe('BrandAnalyticsDialog', () => {
    it('renders the browser/os/device breakdown for the given brand', async () => {
        getBrandLoginAnalyticsMock.mockResolvedValue([
            {
                browser: 'Chrome', os: 'Android', device_type: 'mobile',
                geo_country: 'Brazil', geo_state: 'SP', geo_city: 'São Paulo',
                event_count: 5,
            },
        ]);

        renderDialog(brand());

        // setup.ts stubs every media query as non-matching, so this is the
        // base (phone) layout: stacked rows, not the table.
        expect(await screen.findByText('Chrome')).toBeInTheDocument();
        expect(screen.getByText('Android · mobile')).toBeInTheDocument();
        expect(screen.getByText('5')).toBeInTheDocument();
        expect(screen.getByText('São Paulo, SP, Brazil')).toBeInTheDocument();
        // City is labeled approximate per the spec's accuracy caveat.
        expect(screen.getByText(/aproximad/i)).toBeInTheDocument();
        expect(getBrandLoginAnalyticsMock).toHaveBeenCalledWith('brand-1');
    });

    it('renders the breakdown as a table from sm up', async () => {
        window.matchMedia = ((query: string) => ({
            matches: true,
            media: query,
            onchange: null,
            addListener: () => { },
            removeListener: () => { },
            addEventListener: () => { },
            removeEventListener: () => { },
            dispatchEvent: () => false,
        })) as unknown as typeof window.matchMedia;
        getBrandLoginAnalyticsMock.mockResolvedValue([
            {
                browser: 'Chrome', os: 'Android', device_type: 'mobile',
                geo_country: 'Brazil', geo_state: 'SP', geo_city: 'São Paulo',
                event_count: 5,
            },
        ]);

        renderDialog(brand());

        expect(await screen.findByRole('table')).toBeInTheDocument();
        expect(screen.getByRole('columnheader', { name: 'Navegador' })).toBeInTheDocument();
        expect(screen.getByRole('cell', { name: 'Android' })).toBeInTheDocument();
        expect(screen.getByRole('cell', { name: 'São Paulo, SP, Brazil' })).toBeInTheDocument();
    });

    // A login whose geo lookup was unavailable stores NULLs, which the API
    // flattens to empty strings — the row must still render.
    it('renders a placeholder for empty columns', async () => {
        getBrandLoginAnalyticsMock.mockResolvedValue([
            {
                browser: 'Firefox', os: '', device_type: '',
                geo_country: '', geo_state: '', geo_city: '',
                event_count: 1,
            },
        ]);

        renderDialog(brand());

        expect(await screen.findByText('Firefox')).toBeInTheDocument();
        // Unknown OS/device renders nothing next to the browser name; only
        // the location line falls back to a dash.
        expect(screen.getAllByText('—')).toHaveLength(1);
    });

    it('shows an empty state when the brand has no logins yet', async () => {
        getBrandLoginAnalyticsMock.mockResolvedValue([]);

        renderDialog(brand());

        expect(await screen.findByText('Nenhum acesso registrado.')).toBeInTheDocument();
    });

    it('renders nothing (dialog closed) when brand is null', () => {
        renderDialog(null);

        expect(screen.queryByText('Chrome')).not.toBeInTheDocument();
        expect(getBrandLoginAnalyticsMock).not.toHaveBeenCalled();
    });
});
