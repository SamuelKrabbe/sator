/* eslint-disable react-refresh/only-export-components */
import { render, type RenderOptions, screen, fireEvent, waitFor, act, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from '@/components/ui/provider'
import { Toaster } from '@/components/ui/toaster'
import { LanguageProvider } from '@/i18n'
import { EventsContext } from '@/features/events'
import { AuthProvider } from '@/features/auth'
import { CultivarsProvider } from '@/features/cultivars'
import { FeedbackSyncProvider } from '@/features/feedback'
import { LEGAL_VERSION } from '@/features/legal'
import App from '@/App'

const TestProvider = ({ children }: { children: React.ReactNode }) => (
    <Provider>
        <Toaster />
        {children}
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

/**
 * Renders the full app provider tree (mirrors main.tsx) around <App/>, with
 * MemoryRouter instead of BrowserRouter and a static EventsContext value
 * instead of the real EventsProvider (which opens a real EventSource — not
 * available in jsdom).
 */
export function renderApp(initialRoute: string | { pathname: string; state?: unknown } = '/') {
    return renderWithProvider(
        <MemoryRouter initialEntries={[initialRoute]}>
            <LanguageProvider>
                <EventsContext.Provider value={{ lastEvent: null, error: null }}>
                    <AuthProvider>
                        <CultivarsProvider>
                            <FeedbackSyncProvider>
                                <App />
                            </FeedbackSyncProvider>
                        </CultivarsProvider>
                    </AuthProvider>
                </EventsContext.Provider>
            </LanguageProvider>
        </MemoryRouter>,
    )
}

/**
 * Drives the real SignIn form (4-cell PIN input, auto-submits once all 4
 * chars are filled) rather than hand-writing AuthProvider's internal
 * localStorage cache key, so tests can't drift out of sync with its format.
 * Caller must mock `login` and `getPartnerByID` before calling this.
 */
export async function loginAs(code: string = 'ABCD') {
    const user = userEvent.setup()
    renderApp('/sign-in')

    // Zag's PinInput auto-advance-on-type is unreliable under jsdom (typing
    // the whole code into the first cell drops characters), so each cell is
    // explicitly clicked then typed into one character at a time.
    const cells = screen.getAllByRole('textbox') as HTMLInputElement[]
    for (let i = 0; i < 4; i++) {
        await user.click(cells[i])
        await user.keyboard(code[i])
    }

    await waitFor(() => expect(screen.queryAllByRole('textbox')).toHaveLength(0))
}
