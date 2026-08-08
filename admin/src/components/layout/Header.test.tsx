import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import { Header } from './Header'
import { PageHeaderProvider } from './PageHeaderContext'

vi.mock('./AccountSurface', () => ({
  AccountSurface: ({ trigger }: { trigger: React.ReactNode }) => <div>{trigger}</div>,
}))
vi.mock('@/features/images', () => ({ useImageURL: () => ({ url: null }) }))
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: null, userIsSuperuser: false }) }))

function renderHeader() {
  return render(
    <ChakraProvider value={defaultSystem}>
      <MemoryRouter>
        <PageHeaderProvider>
          <Header />
        </PageHeaderProvider>
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('Header', () => {
  it('mounts its own account trigger below `lg`, where the sidebar is hidden', () => {
    // matchMedia is stubbed to matches:false in the test setup, so `lg` never
    // matches — the regime Sidebar's own trigger is CSS-hidden in too.
    renderHeader()
    expect(screen.getByRole('button', { name: 'Conta' })).toBeInTheDocument()
  })

  // Regression guard: Sidebar's AccountSurface stays subscribed to the same
  // URL-driven open state regardless of CSS visibility, so mounting Header's
  // trigger unconditionally would leave two Popover/Drawer.Root instances
  // reacting to one click — see the comment on Header's isSidebarVisible.
  it('does not mount its own account trigger at `lg`, where the sidebar takes over', () => {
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
    renderHeader()
    expect(screen.queryByRole('button', { name: 'Conta' })).not.toBeInTheDocument()
    matchMediaSpy.mockRestore()
  })
})
