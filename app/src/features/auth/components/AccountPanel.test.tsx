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
import { CHANGELOG } from '@/features/whatsNew'
import { AccountPanel } from './AccountPanel'

const handleLogout = vi.fn()
const setThemePreference = vi.fn()

vi.mock('@/components/ui', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useThemePreference: () => ({ themePreference: 'system', setThemePreference }),
  toaster: { create: vi.fn() },
}))

const { useImageURLMock, installState } = vi.hoisted(() => ({
  useImageURLMock: vi.fn(),
  installState: { availability: null as 'prompt' | 'ios' | null },
}))

vi.mock('@/features/install', () => ({
  useInstall: () => ({ availability: installState.availability, iosStepsOpen: false }),
}))

vi.mock('@/features/images', () => ({ useImageURL: useImageURLMock }))

const brand = { id: '1', name: 'Sementes Boa Vista', code: 'ABC123', partner_id: '9', logo_image_id: null }
const basso = { id: '9', name: 'Basso', logo_image_id: null }
let partner: Record<string, unknown> = basso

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
              onInstall={vi.fn()}
              {...props}
            />
          </AuthContext.Provider>
        </LanguageProvider>
      </MemoryRouter>
    </ChakraProvider>,
  )
}

// _dark needs a real dark context, which a bare ChakraProvider never gives — hence
// the forced-dark tree.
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
              onInstall={vi.fn()}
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
    partner = basso
    installState.availability = null
    // The language test persists 'en', which every later test would otherwise inherit.
    window.localStorage.removeItem(LANGUAGE_STORAGE_KEY)
  })

  it('names the seller and the brand, each with its role, seller first', () => {
    renderPanel()
    const seller = screen.getByText('Basso')
    const sold = screen.getByText('Sementes Boa Vista')
    expect(screen.getByText('Parceiro autorizado')).toBeInTheDocument()
    expect(screen.getByText('Marca')).toBeInTheDocument()
    // The seller is who signed in; the brand is what it sells.
    expect(seller.compareDocumentPosition(sold) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('calls the code an access code, since it belongs to the seller and brand together', () => {
    renderPanel()
    expect(screen.getByText('Código de acesso')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Código de acesso: ABC123' })).toBeInTheDocument()
    expect(screen.getByText('ABC123')).toBeInTheDocument()
  })

  describe('install row', () => {
    it('is absent when install is not possible', () => {
      renderPanel()
      expect(screen.queryByRole('button', { name: 'Instalar aplicativo' })).not.toBeInTheDocument()
    })

    it.each(['prompt', 'ios'] as const)('shows for %s and hands the tap to the surface', async (availability) => {
      installState.availability = availability
      const onInstall = vi.fn()
      renderPanel({ onInstall })
      await userEvent.click(screen.getByRole('button', { name: 'Instalar aplicativo' }))
      expect(onInstall).toHaveBeenCalledTimes(1)
    })

    it('sits after Suporte and before Sair', () => {
      installState.availability = 'prompt'
      renderPanel()
      const labels = ['Suporte', 'Instalar aplicativo', 'Sair'].map((name) => screen.getByRole('button', { name }))
      expect(labels[0].compareDocumentPosition(labels[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(labels[1].compareDocumentPosition(labels[2]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
  })

  describe('store logo', () => {
    const vetmais = { id: '9', name: 'Vetmais', logo_image_id: 'store-img', logo_plate: 'dark' }
    const resolveStore = () =>
      useImageURLMock.mockImplementation((id?: string | null) => ({ url: id === 'store-img' ? 'blob:vetmais' : null }))

    // The footer shows only Basso and MHM, so this is where the seller sees its own logo.
    it("shows the seller's logo on the seller's own plate", () => {
      partner = vetmais
      resolveStore()
      renderPanelDark()
      expect(screen.getByAltText('Vetmais')).toHaveAttribute('src', 'blob:vetmais')
      expect(getComputedStyle(screen.getByTestId('partner-logo-tile')).background).toContain(
        '--chakra-colors-logo-plate-dark',
      )
    })

    it('links the logo to the website saved in admin', () => {
      partner = { ...vetmais, website_url: 'https://vetmais.com.br' }
      resolveStore()
      renderPanel()
      expect(screen.getByAltText('Vetmais').closest('a')).toHaveAttribute('href', 'https://vetmais.com.br')
    })

    it('keeps the tile, with a fallback icon on the ordinary surface, while the logo is unresolved', () => {
      partner = vetmais
      renderPanelDark()
      expect(screen.getByText('Vetmais')).toBeInTheDocument()
      expect(getComputedStyle(screen.getByTestId('partner-logo-tile')).background).toContain(
        '--chakra-colors-surface-container',
      )
    })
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

  describe('Novidades', () => {
    beforeEach(() => window.localStorage.removeItem('whatsNewSeen'))

    it('sits above Suporte, with a dot while there is news unseen, and opens its pane', async () => {
      const onPaneChange = vi.fn()
      renderPanel({ onPaneChange })
      const row = screen.getByRole('button', { name: 'Novidades' })
      const support = screen.getByRole('button', { name: 'Suporte' })

      expect(row.compareDocumentPosition(support) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(row.querySelector('[data-unseen-dot]')).toBeInTheDocument()
      await userEvent.click(row)
      expect(onPaneChange).toHaveBeenCalledWith('whatsNew')
    })

    it('has no dot once the news has been seen', () => {
      window.localStorage.setItem('whatsNewSeen', CHANGELOG[0].id)
      renderPanel()

      expect(screen.getByRole('button', { name: 'Novidades' }).querySelector('[data-unseen-dot]')).toBeNull()
    })

    it('shows the pane with its title, the entry and a way back, and counts the news as seen', async () => {
      const onPaneChange = vi.fn()
      renderPanel({ pane: 'whatsNew', onPaneChange })

      expect(screen.getByText('Novidades')).toBeInTheDocument()
      expect(screen.getByText(CHANGELOG[0].items.pt[0])).toBeInTheDocument()
      expect(window.localStorage.getItem('whatsNewSeen')).toBe(CHANGELOG[0].id)
      await userEvent.click(screen.getByRole('button', { name: 'Voltar' }))
      expect(onPaneChange).toHaveBeenCalledWith('root')
    })
  })
})
