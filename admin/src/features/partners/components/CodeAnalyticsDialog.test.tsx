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
    // Restaura o stub do layout base: o teste sm o troca, e um stub vazado renderiza a tabela
    // aqui em silêncio.
    window.matchMedia = baseMatchMedia;
    // Um render puro pula o harness que fixa o idioma, então o provider seguiria o en-US do jsdom
    // e as asserções em pt errariam.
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

        // O setup.ts faz toda media query não casar, então este é o layout base (celular): linhas
        // empilhadas, não a tabela.
        expect(await screen.findByText('Chrome')).toBeInTheDocument();
        expect(screen.getByText('Vetmais · Ponto Alto')).toBeInTheDocument();
        expect(screen.getByText('Android · Celular')).toBeInTheDocument();
        expect(screen.getByText('5')).toBeInTheDocument();
        expect(screen.getByText('São Paulo, SP, Brazil')).toBeInTheDocument();
        // A cidade é rotulada aproximada pela ressalva de precisão da spec.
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

    // Um login cuja consulta de geo falhou grava NULLs, que a API achata em strings vazias; a linha
    // ainda precisa renderizar.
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
        // SO/dispositivo desconhecido não renderiza nada ao lado do navegador; só a linha de local cai
        // para um travessão.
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
