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

/** Seeds localStorage so the AcceptTerms gate doesn't block the rest of the app. */
export function acceptLegalTerms() {
    localStorage.setItem(
        'legalAcceptance',
        JSON.stringify({ version: LEGAL_VERSION, acceptedAt: new Date().toISOString() }),
    )
}

// The full provider tree from main.tsx, with MemoryRouter and a static events
// context — the real one opens an EventSource jsdom does not have.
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
    // Rendered beside App inside the router, for a probe that reads router state.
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

// Drives the real sign-in form rather than hand-writing the cache key, so tests
// cannot drift from its format. Mock login and getPartnerByID first.
export async function loginAs(code: string = 'ABCD') {
    const user = userEvent.setup()
    renderApp('/sign-in')

    // Zag's auto-advance drops characters under jsdom, so each cell is clicked and
    // typed into individually.
    const cells = screen.getAllByRole('textbox') as HTMLInputElement[]
    for (let i = 0; i < 4; i++) {
        await user.click(cells[i])
        await user.keyboard(code[i])
    }

    await waitFor(() => expect(screen.queryAllByRole('textbox')).toHaveLength(0))
}
