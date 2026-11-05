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

/** Semeia o localStorage para o gate do AcceptTerms não bloquear o resto do app. */
export function acceptLegalTerms() {
    localStorage.setItem(
        'legalAcceptance',
        JSON.stringify({ version: LEGAL_VERSION, acceptedAt: new Date().toISOString() }),
    )
}

/** A árvore de providers completa do main.tsx, com MemoryRouter e um contexto de eventos
    estático: o real abre um EventSource que o jsdom não tem. */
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

/** Usa o formulário real em vez de escrever a chave de cache à mão. Os inputs são achados pelo
    tipo: não estão ligados a rótulos, e os placeholders dependem do idioma. */
export async function loginAs(email: string = 'owner@example.com', password: string = 'password') {
    const user = userEvent.setup()
    const { container } = renderApp('/sign-in')

    // O GuestRoute fica girando até getMe resolver, então o formulário não monta de forma síncrona.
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
