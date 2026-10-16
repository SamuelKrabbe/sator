import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { LanguageProvider, LANGUAGE_STORAGE_KEY } from '@/i18n'
import { AuthContext } from '@/features/auth/context/AuthContext'
import { system } from '@/theme'
import { AccountPanel } from './AccountPanel'

const handleLogout = vi.fn()
const setThemePreference = vi.fn()

vi.mock('@/components/ui', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useThemePreference: () => ({ themePreference: 'system', setThemePreference }),
  toaster: { create: vi.fn() },
}))

vi.mock('@/features/images', () => ({ useImageURL: () => ({ url: null }) }))

const user = { id: '1', is_superuser: false, name: 'Samuel', email: 'samuel@example.com', avatar_image_id: null }

function renderPanel(props: Partial<React.ComponentProps<typeof AccountPanel>> = {}) {
  return render(
    <ChakraProvider value={system}>
      <MemoryRouter>
        <LanguageProvider>
          <AuthContext.Provider
            value={{
              user: user as never,
              userIsSuperuser: false,
              isAuthenticated: true,
              isLoading: false,
              setUser: vi.fn(),
              refetchUser: vi.fn(),
              handleLogout,
            }}
          >
            <AccountPanel pane="root" onPaneChange={vi.fn()} onClose={vi.fn()} {...props} />
          </AuthContext.Provider>
        </LanguageProvider>
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('AccountPanel', () => {
  beforeEach(() => {
    handleLogout.mockClear()
    setThemePreference.mockClear()
  })

  it('shows the user identity', () => {
    renderPanel()
    expect(screen.getByText('Samuel')).toBeInTheDocument()
    expect(screen.getByText('samuel@example.com')).toBeInTheDocument()
  })

  it('shows the current theme preference on the theme row', () => {
    renderPanel()
    expect(screen.getByRole('button', { name: /Theme/ })).toHaveTextContent('System')
  })

  it('pushes to the theme pane', async () => {
    const onPaneChange = vi.fn()
    renderPanel({ onPaneChange })
    await userEvent.click(screen.getByRole('button', { name: /Theme/ }))
    expect(onPaneChange).toHaveBeenCalledWith('theme')
  })

  it('selects a theme and returns to the root pane', async () => {
    const onPaneChange = vi.fn()
    renderPanel({ pane: 'theme', onPaneChange })
    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(setThemePreference).toHaveBeenCalledWith('dark')
    expect(onPaneChange).toHaveBeenCalledWith('root')
  })

  it('marks the active theme on the theme pane', () => {
    renderPanel({ pane: 'theme' })
    expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'true')
  })

  it('selects a language and returns to the root pane', async () => {
    // setLanguage is real, not a spy, so it is asserted through the persisted language.
    const onPaneChange = vi.fn()
    renderPanel({ pane: 'language', onPaneChange })
    await userEvent.click(screen.getByRole('radio', { name: 'English' }))
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en')
    expect(onPaneChange).toHaveBeenCalledWith('root')
  })

  it('goes back from a detail pane', async () => {
    const onPaneChange = vi.fn()
    renderPanel({ pane: 'language', onPaneChange })
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(onPaneChange).toHaveBeenCalledWith('root')
  })

  it('signs out', async () => {
    renderPanel()
    await userEvent.click(screen.getByRole('button', { name: /Sign out/i }))
    expect(handleLogout).toHaveBeenCalled()
  })

  it('links to the profile page and closes on the way', async () => {
    const onClose = vi.fn()
    renderPanel({ onClose })
    const link = screen.getByRole('link', { name: /perfil|profile/i })
    expect(link).toHaveAttribute('href', '/profile')
    await userEvent.click(link)
    expect(onClose).toHaveBeenCalled()
  })

  it('links to users below lg, where the bottom bar has no room for them', async () => {
    const onClose = vi.fn()
    renderPanel({ onClose })
    const link = screen.getByRole('link', { name: /Usuários|Users/ })
    expect(link).toHaveAttribute('href', '/users')
    await userEvent.click(link)
    expect(onClose).toHaveBeenCalled()
  })

  it('links to footer entries below lg too', () => {
    renderPanel()
    expect(screen.getByRole('link', { name: /Rodapé|Footer/ })).toHaveAttribute('href', '/footer')
  })

  it('leaves users to the sidebar from lg up', () => {
    const original = window.matchMedia
    window.matchMedia = ((query: string) => ({ ...original(query), matches: true })) as typeof window.matchMedia
    try {
      renderPanel()
      expect(screen.queryByRole('link', { name: /Usuários|Users/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('link', { name: /Rodapé|Footer/ })).not.toBeInTheDocument()
    } finally {
      window.matchMedia = original
    }
  })

  it('has no support row', () => {
    renderPanel()
    expect(screen.queryByRole('button', { name: /Suporte/ })).not.toBeInTheDocument()
  })

  it('links to both legal documents', () => {
    renderPanel()
    expect(screen.getByRole('link', { name: /Privacy|Policy/ })).toHaveAttribute('href', '/legal/privacy')
    expect(screen.getByRole('link', { name: /Terms/ })).toHaveAttribute('href', '/legal/terms')
  })
})
