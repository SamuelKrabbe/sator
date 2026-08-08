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

describe('AccountPanel', () => {
  beforeEach(() => {
    handleLogout.mockClear()
    setThemePreference.mockClear()
  })

  it('shows the brand identity', () => {
    renderPanel()
    expect(screen.getByText('Sementes Boa Vista')).toBeInTheDocument()
    expect(screen.getByText('ABC123')).toBeInTheDocument()
    expect(screen.getByText('AUTHORIZED PARTNER: Basso')).toBeInTheDocument()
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
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(onPaneChange).toHaveBeenCalledWith('root')
  })

  it('signs out', async () => {
    renderPanel()
    await userEvent.click(screen.getByRole('button', { name: /Sign Out/ }))
    expect(handleLogout).toHaveBeenCalled()
  })

  it('opens support through the callback, not inline', async () => {
    const onOpenSupport = vi.fn()
    renderPanel({ onOpenSupport })
    await userEvent.click(screen.getByRole('button', { name: /Support/ }))
    expect(onOpenSupport).toHaveBeenCalled()
  })

  it('links to both legal documents', () => {
    renderPanel()
    expect(screen.getByRole('link', { name: /Privacy|Policy/ })).toHaveAttribute('href', '/legal/privacy')
    expect(screen.getByRole('link', { name: /Terms/ })).toHaveAttribute('href', '/legal/terms')
  })
})
