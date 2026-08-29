/* eslint-disable react-refresh/only-export-components */
import { render, type RenderOptions, screen, fireEvent, waitFor, act, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from '@/components/ui/provider'
import { Toaster } from '@/components/ui/toaster'
import { LanguageProvider, LANGUAGE_STORAGE_KEY } from '@/i18n'
import { EventsContext } from '@/features/events'
import { AuthProvider } from '@/features/auth'
import { CultivarsProvider } from '@/features/cultivars'
import { PartnersProvider } from '@/features/partners'
import { UsersProvider } from '@/features/users'
import { LEGAL_VERSION } from '@/features/legal'
import App from '@/App'

const TestProvider = ({ children }: { children: React.ReactNode }) => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'pt')
    return (
        <Provider>
            <Toaster />
            <LanguageProvider>{children}</LanguageProvider>
        </Provider>
    )
}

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
export function renderApp(initialRoute: string = '/') {
    return renderWithProvider(
        <MemoryRouter initialEntries={[initialRoute]}>
            <AuthProvider>
                <EventsContext.Provider value={{ lastEvent: null, error: null }}>
                    <CultivarsProvider>
                        <PartnersProvider>
                            <UsersProvider>
                                <App />
                            </UsersProvider>
                        </PartnersProvider>
                    </CultivarsProvider>
                </EventsContext.Provider>
            </AuthProvider>
        </MemoryRouter>,
    )
}

// Drives the real form rather than hand-writing the cache key. Inputs are found by
// type: they are not wired to labels, and placeholders are language-dependent.
export async function loginAs(email: string = 'owner@example.com', password: string = 'password') {
    const user = userEvent.setup()
    const { container } = renderApp('/sign-in')

    // GuestRoute spins until getMe resolves, so the form is not mounted synchronously.
    await waitFor(() => expect(container.querySelector('input[type="email"]')).toBeInTheDocument())

    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement
    const passwordInput = container.querySelector('input[type="password"]') as HTMLInputElement
    await user.type(emailInput, email)
    await user.type(passwordInput, password)

    const submitButton = container.querySelector('button[type="submit"]') as HTMLButtonElement
    await user.click(submitButton)

    await waitFor(() => expect(container.querySelector('input[type="email"]')).not.toBeInTheDocument())
    return { container }
}
