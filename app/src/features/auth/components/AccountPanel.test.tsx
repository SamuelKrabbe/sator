import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { LanguageProvider, LANGUAGE_STORAGE_KEY } from '@/i18n'
import { AuthContext } from '@/features/auth/context/AuthContext'
import { toaster } from '@/components/ui'
import { Provider } from '@/components/ui/provider'
import { system } from '@/theme'
import { AccountPanel } from './AccountPanel'

const handleLogout = vi.fn()
const setThemePreference = vi.fn()

vi.mock('@/components/ui', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useThemePreference: () => ({ themePreference: 'system', setThemePreference }),
  toaster: { create: vi.fn() },
}))

const { useImageURLMock } = vi.hoisted(() => ({ useImageURLMock: vi.fn() }))

vi.mock('@/features/images', () => ({ useImageURL: useImageURLMock }))

const brand = { id: '1', name: 'Sementes Boa Vista', code: 'ABC123', partner_id: '9', logo_image_id: null }
const partner = { id: '9', name: 'Basso', logo_image_id: null }

function renderPanel(props: Partial<React.ComponentProps<typeof AccountPanel>> = {}) {
  return render(
    <ChakraProvider value={system}>
      <MemoryRouter>
        <LanguageProvider>
          <AuthContext.Provider
            value={{
              brand: brand as never,
              partner: partner as never,
              isAuthenticated: true,
              isLoading: false,
              setBrand: vi.fn(),
              handleLogout,
            }}
          >
            <AccountPanel
              pane="root"
              onPaneChange={vi.fn()}
              onClose={vi.fn()}
              onOpenSupport={vi.fn()}
              {...props}
            />
          </AuthContext.Provider>
        </LanguageProvider>
      </MemoryRouter>
    </ChakraProvider>,
  )
}

// Chakra's `_dark` styles only activate under an actual dark theme context
// (the `.dark` class next-themes puts on <html>) — a bare ChakraProvider
// never triggers them, so this asserts against a forced-dark tree rather
// than the plain one renderPanel uses everywhere else.
function renderPanelDark(props: Partial<React.ComponentProps<typeof AccountPanel>> = {}) {
  return render(
    <Provider forcedTheme="dark">
      <MemoryRouter>
        <LanguageProvider>
          <AuthContext.Provider
            value={{
              brand: brand as never,
              partner: partner as never,
              isAuthenticated: true,
              isLoading: false,
              setBrand: vi.fn(),
              handleLogout,
            }}
          >
            <AccountPanel
              pane="root"
              onPaneChange={vi.fn()}
              onClose={vi.fn()}
              onOpenSupport={vi.fn()}
              {...props}
            />
          </AuthContext.Provider>
        </LanguageProvider>
      </MemoryRouter>
    </Provider>,
  )
}

describe('AccountPanel', () => {
  beforeEach(() => {
    handleLogout.mockClear()
    setThemePreference.mockClear()
    vi.mocked(toaster.create).mockClear()
    useImageURLMock.mockReturnValue({ url: null })
    // The language pane test below persists 'en' via the real LanguageProvider;
    // without clearing it, every later test in this file inherits English
    // from localStorage instead of the pt-BR the rest of this file asserts.
    window.localStorage.removeItem(LANGUAGE_STORAGE_KEY)
  })

  it('shows the brand identity', () => {
    renderPanel()
    expect(screen.getByText('Sementes Boa Vista')).toBeInTheDocument()
    // The code is four opaque characters; the label is what makes it readable.
    expect(screen.getByText('Código da marca')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Código da marca: ABC123' })).toBeInTheDocument()
    expect(screen.getByText('ABC123')).toBeInTheDocument()
    expect(screen.getByText('PARCEIRO AUTORIZADO: Basso')).toBeInTheDocument()
  })

  it('plates the logo tile in dark mode when a brand logo is present', () => {
    useImageURLMock.mockReturnValue({ url: 'https://example.com/logo.png' })
    renderPanelDark()
    expect(getComputedStyle(screen.getByTestId('brand-logo-tile')).background).toContain(
      '--chakra-colors-logo-plate',
    )
  })

  it('keeps the fallback icon tile on the ordinary surface in dark mode when there is no brand logo', () => {
    renderPanelDark()
    expect(getComputedStyle(screen.getByTestId('brand-logo-tile')).background).toContain(
      '--chakra-colors-surface-container',
    )
  })

  it('does not claim success when the clipboard write fails', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'))
    Object.assign(navigator, { clipboard: { writeText } })
    renderPanel()

    await userEvent.click(screen.getByRole('button', { name: /ABC123/ }))

    await waitFor(() => expect(writeText).toHaveBeenCalled())
    await waitFor(() => expect(toaster.create).toHaveBeenCalled())
    expect(vi.mocked(toaster.create).mock.calls.every(([options]) => options?.type === 'error')).toBe(true)
  })

  it('shows the current theme preference on the theme row', () => {
    renderPanel()
    expect(screen.getByRole('button', { name: /Tema/ })).toHaveTextContent('Sistema')
  })

  it('pushes to the theme pane', async () => {
    const onPaneChange = vi.fn()
    renderPanel({ onPaneChange })
    await userEvent.click(screen.getByRole('button', { name: /Tema/ }))
    expect(onPaneChange).toHaveBeenCalledWith('theme')
  })

  it('selects a theme and returns to the root pane', async () => {
    const onPaneChange = vi.fn()
    renderPanel({ pane: 'theme', onPaneChange })
    await userEvent.click(screen.getByRole('radio', { name: 'Escuro' }))
    expect(setThemePreference).toHaveBeenCalledWith('dark')
    expect(onPaneChange).toHaveBeenCalledWith('root')
  })

  it('marks the active theme on the theme pane', () => {
    renderPanel({ pane: 'theme' })
    expect(screen.getByRole('radio', { name: 'Sistema' })).toHaveAttribute('aria-checked', 'true')
  })

  it('selects a language and returns to the root pane', async () => {
    // setLanguage comes from the real LanguageProvider, not a mock (unlike
    // theme's setThemePreference above) — asserted through its one
    // observable side effect, the persisted language, rather than a spy.
    const onPaneChange = vi.fn()
    renderPanel({ pane: 'language', onPaneChange })
    await userEvent.click(screen.getByRole('radio', { name: 'English' }))
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en')
    expect(onPaneChange).toHaveBeenCalledWith('root')
  })

  it('goes back from a detail pane', async () => {
    const onPaneChange = vi.fn()
    renderPanel({ pane: 'language', onPaneChange })
    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(onPaneChange).toHaveBeenCalledWith('root')
  })

  it('signs out', async () => {
    renderPanel()
    await userEvent.click(screen.getByRole('button', { name: /Sair/ }))
    expect(handleLogout).toHaveBeenCalled()
  })

  it('opens support through the callback, not inline', async () => {
    const onOpenSupport = vi.fn()
    renderPanel({ onOpenSupport })
    await userEvent.click(screen.getByRole('button', { name: /Suporte/ }))
    expect(onOpenSupport).toHaveBeenCalled()
  })

  it('links to both legal documents', () => {
    renderPanel()
    expect(screen.getByRole('link', { name: /Privacidade/ })).toHaveAttribute('href', '/legal/privacy')
    expect(screen.getByRole('link', { name: /Termos/ })).toHaveAttribute('href', '/legal/terms')
  })
})
