import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { Sidebar } from './Sidebar'
import { system } from '@/theme'

vi.mock('@/features/auth/context', () => ({
  useAuth: () => ({ user: { name: 'Ana Souza', email: 'ana@example.com' }, setUser: vi.fn() }),
}))
vi.mock('@/features/auth/api', () => ({ logout: vi.fn().mockResolvedValue(undefined) }))
vi.mock('@/features/images', () => ({ useImageURL: () => ({ url: null }) }))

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
    // matchMedia is stubbed to matches:false in the test setup, so the sidebar
    // would default to collapsed; seed the expanded state for label assertions.
    window.localStorage.setItem(COLLAPSED_KEY, 'false')
  })

  it('renders every management destination as a keyboard-reachable link', () => {
    renderSidebar()
    const partners = screen.getByRole('link', { name: 'Parceiros' })
    expect(partners).toHaveAttribute('href', '/partners')
    expect(partners).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Usuários' })).toHaveAttribute('href', '/users')
  })

  it('reaches the first destination by keyboard alone', async () => {
    const user = userEvent.setup()
    renderSidebar()
    await user.tab()
    await user.tab()
    expect(screen.getByRole('link', { name: 'Parceiros' })).toHaveFocus()
  })

  it('keeps every destination named while collapsed', () => {
    window.localStorage.setItem(COLLAPSED_KEY, 'true')
    renderSidebar()
    expect(screen.getByRole('link', { name: 'Parceiros' })).toBeInTheDocument()
  })

  it('keeps sign out reachable while collapsed', () => {
    window.localStorage.setItem(COLLAPSED_KEY, 'true')
    renderSidebar()
    expect(screen.getByRole('button', { name: /sair|sign out/i })).toBeInTheDocument()
  })

  it('falls back to the breakpoint default when no state is stored', () => {
    window.localStorage.removeItem(COLLAPSED_KEY)
    // isDesktop=false would render collapsed regardless of what the storage
    // initializer returns, so stub matches:true — only then does an
    // incorrect `false` (instead of `null`) fallback show up as collapsed.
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
