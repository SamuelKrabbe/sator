/* eslint-disable react-refresh/only-export-components */
import { render, type RenderOptions, screen, fireEvent, waitFor, act, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from '@/components/ui/provider'
import { Toaster } from '@/components/ui/toaster'
import { LanguageProvider } from '@/i18n'
import { EventsContext, type SessionEndReason } from '@/features/events'
import { AuthProvider } from '@/features/auth'
import { CultivarsProvider } from '@/features/cultivars'
import { StandardsProvider } from '@/features/standards'
import { FeedbackSyncProvider } from '@/features/feedback'
import { LEGAL_VERSION } from '@/features/legal'
import App from '@/App'

const TestProvider = ({ children }: { children: React.ReactNode }) => (
    <Provider>
        <Toaster />
        <LanguageProvider>{children}</LanguageProvider>
    </Provider>
)

const renderWithProvider = (ui: React.ReactElement, options?: RenderOptions) =>
    render(ui, { wrapper: TestProvider, ...options })

export { screen, fireEvent, waitFor, act, within, userEvent }
export { renderWithProvider as render }

/** Preenche o localStorage para o gate do AcceptTerms não bloquear o resto do app. */
export function acceptLegalTerms() {
    localStorage.setItem(
        'legalAcceptance',
        JSON.stringify({ version: LEGAL_VERSION, acceptedAt: new Date().toISOString() }),
    )
}

// A árvore de providers inteira do main.tsx, com MemoryRouter e um contexto de eventos
// estático: o real abre um EventSource que o jsdom não tem.
export function renderApp(
    initialRoute: string | { pathname: string; state?: unknown } = '/',
    events: Partial<{
        lastEvent: null
        error: null
        revokedAt: number
        revokeReason: SessionEndReason
        refreshAt: number
        bindSession: (sessionKey: string | null) => void
    }> = {},
    // Renderizado ao lado do App dentro do router, para uma sonda que lê o estado do router.
    extra?: React.ReactNode,
) {
    return renderWithProvider(
        <MemoryRouter initialEntries={[initialRoute]}>
            <EventsContext.Provider value={{ lastEvent: null, error: null, revokedAt: 0, refreshAt: 0, bindSession: () => {}, ...events }}>
                <AuthProvider>
                    <StandardsProvider>
                        <CultivarsProvider>
                            <FeedbackSyncProvider>
                                <App />
                                {extra}
                            </FeedbackSyncProvider>
                        </CultivarsProvider>
                    </StandardsProvider>
                </AuthProvider>
            </EventsContext.Provider>
        </MemoryRouter>,
    )
}

// Usa o formulário de login real em vez de escrever a chave do cache à mão, para os testes
// não divergirem do formato. Faça mock de login e getPartnerByID antes.
export async function loginAs(code: string = 'ABCD') {
    const user = userEvent.setup()
    renderApp('/sign-in')

    // O avanço automático do zag perde caracteres no jsdom, então cada célula é clicada e
    // preenchida individualmente.
    const cells = screen.getAllByRole('textbox') as HTMLInputElement[]
    for (let i = 0; i < 4; i++) {
        await user.click(cells[i])
        await user.keyboard(code[i])
    }

    await waitFor(() => expect(screen.queryAllByRole('textbox')).toHaveLength(0))
}
