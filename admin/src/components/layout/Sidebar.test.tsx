import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { Sidebar } from './Sidebar'
import { system } from '@/theme'
import { NAV_ITEMS } from '@/constants/navigation'
import { glyphOf, glyphInLink } from '@/test/glyph'

vi.mock('@/features/auth/context', () => ({
  useAuth: () => ({ user: { name: 'Ana Souza', email: 'ana@example.com' } }),
}))
vi.mock('@/features/images', () => ({ useImageURL: () => ({ url: null }) }))
vi.mock('./AccountSurface', () => ({
  AccountSurface: ({ trigger }: { trigger: React.ReactNode }) => <div>{trigger}</div>,
}))

const COLLAPSED_KEY = 'sator-admin-sidebar-collapsed'

function renderSidebar(route = '/partners') {
  return render(
    <ChakraProvider value={system}>
      <MemoryRouter initialEntries={[route]}>
        <Sidebar />
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('Sidebar', () => {
  beforeEach(() => {
    window.localStorage.clear()
    // O setup fixa matchMedia em matches:false, então a sidebar começaria recolhida; o estado
    // expandido é semeado para as verificações de rótulo.
    window.localStorage.setItem(COLLAPSED_KEY, 'false')
  })

  it('renders every management destination as a keyboard-reachable link', () => {
    renderSidebar()
    const partners = screen.getByRole('link', { name: 'Parceiros' })
    expect(partners).toHaveAttribute('href', '/partners')
    expect(partners).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Usuários' })).toHaveAttribute('href', '/users')
  })

  it('keeps the parent destination active on its record pages, current only on the exact route', () => {
    renderSidebar('/cultivars/abc')
    const cultivars = screen.getByRole('link', { name: 'Cultivares' })
    expect(cultivars).toHaveAttribute('aria-current', 'true')
    expect(glyphInLink('Cultivares')).toBe(glyphOf(NAV_ITEMS.find((i) => i.path === '/cultivars')!.iconActive))
    expect(screen.getByRole('link', { name: 'Parceiros' })).not.toHaveAttribute('aria-current')
  })

  it('does not match a destination whose path merely starts with another', () => {
    renderSidebar('/partnersX')
    expect(screen.getByRole('link', { name: 'Parceiros' })).not.toHaveAttribute('aria-current')
  })

  it('fills the active destination glyph and outlines the rest', () => {
    renderSidebar('/users')
    const users = NAV_ITEMS.find((i) => i.path === '/users')!
    const partners = NAV_ITEMS.find((i) => i.path === '/partners')!
    expect(glyphInLink('Usuários')).toBe(glyphOf(users.iconActive))
    expect(glyphInLink('Parceiros')).toBe(glyphOf(partners.icon))
  })

  it('reaches the first destination by keyboard alone', async () => {
    const user = userEvent.setup()
    renderSidebar()
    await user.tab()
    await user.tab()
    expect(screen.getByRole('link', { name: 'Parceiros' })).toHaveFocus()
  })

  it('shows the account row as clickable under the mouse', () => {
    // O rodapé só existe onde a sidebar aparece.
    const wide = vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: /min-width/.test(query), media: query, onchange: null, dispatchEvent: () => false,
      addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
    }))
    renderSidebar()
    expect(getComputedStyle(screen.getByRole('button', { name: 'Conta' })).cursor).toBe('pointer')
    wide.mockRestore()
  })

  it('keeps every destination named while collapsed', () => {
    window.localStorage.setItem(COLLAPSED_KEY, 'true')
    renderSidebar()
    expect(screen.getByRole('link', { name: 'Parceiros' })).toBeInTheDocument()
  })

  // O trigger precisa estar ausente em JS abaixo de lg, não só oculto por CSS, então estes testes
  // precisam que a query de lg case.
  function stubDesktopMediaQuery() {
    const matchMediaSpy = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: () => { },
      removeListener: () => { },
      addEventListener: () => { },
      removeEventListener: () => { },
      dispatchEvent: () => false,
    }))
    return () => matchMediaSpy.mockRestore()
  }

  it('keeps the account trigger reachable while expanded', () => {
    const restore = stubDesktopMediaQuery()
    renderSidebar()
    expect(screen.getByRole('button', { name: 'Conta' })).toBeInTheDocument()
    restore()
  })

  it('keeps the account trigger reachable while collapsed', () => {
    window.localStorage.setItem(COLLAPSED_KEY, 'true')
    const restore = stubDesktopMediaQuery()
    renderSidebar()
    expect(screen.getByRole('button', { name: 'Conta' })).toBeInTheDocument()
    restore()
  })

  it('falls back to the breakpoint default when no state is stored', () => {
    window.localStorage.removeItem(COLLAPSED_KEY)
    // Simula um match: só assim um fallback false errado aparece como recolhido.
    const matchMediaSpy = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: () => { },
      removeListener: () => { },
      addEventListener: () => { },
      removeEventListener: () => { },
      dispatchEvent: () => false,
    }))
    renderSidebar()
    expect(screen.getByRole('button', { name: /recolher|collapse/i })).toBeInTheDocument()
    matchMediaSpy.mockRestore()
  })

  it('ignores a malformed stored value', () => {
    window.localStorage.setItem(COLLAPSED_KEY, 'yes')
    const matchMediaSpy = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: () => { },
      removeListener: () => { },
      addEventListener: () => { },
      removeEventListener: () => { },
      dispatchEvent: () => false,
    }))
    renderSidebar()
    expect(screen.getByRole('button', { name: /recolher|collapse/i })).toBeInTheDocument()
    matchMediaSpy.mockRestore()
  })

  it('persists the collapsed state across remounts', async () => {
    const user = userEvent.setup()
    const { unmount } = renderSidebar()
    await user.click(screen.getByRole('button', { name: /recolher|collapse/i }))
    unmount()
    renderSidebar()
    expect(screen.getByRole('button', { name: /expandir|expand/i })).toBeInTheDocument()
  })
})
