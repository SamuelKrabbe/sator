import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { PartnerBrand } from '@/features/partners';
import { Provider } from '@/components/ui/provider';
import { LanguageProvider, LANGUAGE_STORAGE_KEY } from '@/i18n';
import { CodeAnalyticsDialog } from './CodeAnalyticsDialog';

const { getPartnerBrandLoginAnalyticsMock } = vi.hoisted(() => ({
    getPartnerBrandLoginAnalyticsMock: vi.fn(),
}));

vi.mock('@/features/partners/api', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    getPartnerBrandLoginAnalytics: getPartnerBrandLoginAnalyticsMock,
}));

function code(overrides: Partial<PartnerBrand> = {}): PartnerBrand {
    return {
        id: 'code-1',
        partner_id: 'partner-1',
        brand_id: 'brand-1',
        code: '1234',
        is_test: false,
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
                <CodeAnalyticsDialog code={value} title="Vetmais · Ponto Alto" onClose={() => { }} />
            </LanguageProvider>
        </Provider>,
    );
}

const baseMatchMedia = window.matchMedia;

beforeEach(() => {
    vi.clearAllMocks();
    // Put the base-layout stub back: the sm test swaps it, and a leaked stub silently
    // renders the table here.
    window.matchMedia = baseMatchMedia;
    // A bare render skips the harness that pins the language, so the provider would
    // follow jsdom's en-US and the pt assertions would miss.
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'pt');
});

describe('CodeAnalyticsDialog', () => {
    it('renders the browser/os/device breakdown for the given code', async () => {
        getPartnerBrandLoginAnalyticsMock.mockResolvedValue([
            {
                browser: 'Chrome', os: 'Android', device_type: 'mobile',
                geo_country: 'Brazil', geo_state: 'SP', geo_city: 'São Paulo',
                event_count: 5,
            },
        ]);

        renderDialog(code());

        // setup.ts stubs every media query as non-matching, so this is the
        // base (phone) layout: stacked rows, not the table.
        expect(await screen.findByText('Chrome')).toBeInTheDocument();
        expect(screen.getByText('Vetmais · Ponto Alto')).toBeInTheDocument();
        expect(screen.getByText('Android · Celular')).toBeInTheDocument();
        expect(screen.getByText('5')).toBeInTheDocument();
        expect(screen.getByText('São Paulo, SP, Brazil')).toBeInTheDocument();
        // City is labeled approximate per the spec's accuracy caveat.
        expect(screen.getByText(/aproximad/i)).toBeInTheDocument();
        expect(getPartnerBrandLoginAnalyticsMock).toHaveBeenCalledWith('code-1');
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
        getPartnerBrandLoginAnalyticsMock.mockResolvedValue([
            {
                browser: 'Chrome', os: 'Android', device_type: 'mobile',
                geo_country: 'Brazil', geo_state: 'SP', geo_city: 'São Paulo',
                event_count: 5,
            },
        ]);

        renderDialog(code());

        expect(await screen.findByRole('table')).toBeInTheDocument();
        expect(screen.getByRole('columnheader', { name: 'Navegador' })).toBeInTheDocument();
        expect(screen.getByRole('cell', { name: 'Android' })).toBeInTheDocument();
        expect(screen.getByRole('cell', { name: 'Celular' })).toBeInTheDocument();
        expect(screen.getByRole('cell', { name: 'São Paulo, SP, Brazil' })).toBeInTheDocument();
    });

    // A login whose geo lookup was unavailable stores NULLs, which the API
    // flattens to empty strings — the row must still render.
    it('renders a placeholder for empty columns', async () => {
        getPartnerBrandLoginAnalyticsMock.mockResolvedValue([
            {
                browser: 'Firefox', os: '', device_type: '',
                geo_country: '', geo_state: '', geo_city: '',
                event_count: 1,
            },
        ]);

        renderDialog(code());

        expect(await screen.findByText('Firefox')).toBeInTheDocument();
        // Unknown OS/device renders nothing next to the browser name; only
        // the location line falls back to a dash.
        expect(screen.getAllByText('—')).toHaveLength(1);
    });

    it('names an unrecognised device type as unknown instead of showing the raw value', async () => {
        getPartnerBrandLoginAnalyticsMock.mockResolvedValue([
            {
                browser: 'Firefox', os: 'Linux', device_type: 'unknown',
                geo_country: '', geo_state: '', geo_city: '',
                event_count: 1,
            },
        ]);

        renderDialog(code());

        expect(await screen.findByText('Linux · Desconhecido')).toBeInTheDocument();
    });

    it('shows an empty state when the code has no logins yet', async () => {
        getPartnerBrandLoginAnalyticsMock.mockResolvedValue([]);

        renderDialog(code());

        expect(await screen.findByText('Nenhum acesso registrado.')).toBeInTheDocument();
    });

    it('renders nothing (dialog closed) when code is null', () => {
        renderDialog(null);

        expect(screen.queryByText('Chrome')).not.toBeInTheDocument();
        expect(getPartnerBrandLoginAnalyticsMock).not.toHaveBeenCalled();
    });
});
