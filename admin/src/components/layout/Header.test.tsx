import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { system } from '@/theme'
import type { DictKey } from '@/i18n'
import { textStyles } from '@/theme/tokens'
import { Header } from './Header'
import { PageHeaderProvider, usePageHeader } from './PageHeaderContext'

vi.mock('./AccountSurface', () => ({
  AccountSurface: ({ trigger }: { trigger: React.ReactNode }) => <div>{trigger}</div>,
}))
vi.mock('@/features/images', () => ({ useImageURL: () => ({ url: null }) }))
const { authState } = vi.hoisted(() => ({ authState: { user: null, userIsSuperuser: false } }))
vi.mock('@/features/auth', () => ({ useAuth: () => authState }))

function renderHeader(titleKey?: DictKey, backTo?: string) {
  return render(
    // The app's own system, not defaultSystem: this file asserts on a type
    // role, which only resolves against the real textStyles.
    <ChakraProvider value={system}>
      <MemoryRouter>
        <PageHeaderProvider>
          <TitleSetter titleKey={titleKey} backTo={backTo} />
          <Header />
        </PageHeaderProvider>
      </MemoryRouter>
    </ChakraProvider>,
  )
}

function TitleSetter({ titleKey, backTo }: { titleKey?: DictKey; backTo?: string }) {
  usePageHeader(titleKey ?? 'pageTitles.cultivars', backTo)
  return null
}

describe('Header', () => {
  // The equivalent slip in app/ (the header title a type step below the card
  // titles under it) was assertable and simply never asserted.
  it('renders the page title one type step above the card titles beneath it', () => {
    renderHeader('pageTitles.cultivars')
    const title = screen.getByRole('heading', { name: 'Cultivares' })
    expect(title).toHaveStyle({ fontSize: textStyles.sectionTitle.value.fontSize })
  })

  // The sidebar names the page at lg; a painted title only repeated it.
  it('keeps the title visible below `lg` and screen-reader-only at `lg`', () => {
    const { unmount } = renderHeader('pageTitles.cultivars')
    expect(screen.getByRole('heading', { name: 'Cultivares' })).not.toHaveStyle({ position: 'absolute' })
    unmount()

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
    try {
      renderHeader('pageTitles.cultivars')
      expect(screen.getByRole('heading', { level: 1, name: 'Cultivares' })).toHaveStyle({ position: 'absolute', width: '1px' })
    } finally {
      matchMediaSpy.mockRestore()
    }
  })

  // A record page on a phone has no sidebar and no breadcrumb: the arrow is the only way up.
  it('shows a back arrow to the parent list below `lg` on a record page', () => {
    renderHeader('pageTitles.partners', '/partners')
    expect(screen.getByRole('link', { name: 'Voltar' })).toHaveAttribute('href', '/partners')
  })

  it('shows no back arrow on a list page', () => {
    renderHeader('pageTitles.partners')
    expect(screen.queryByRole('link', { name: 'Voltar' })).not.toBeInTheDocument()
  })

  it('mounts its own account trigger below `lg`, where the sidebar is hidden', () => {
    // matchMedia is stubbed to matches:false in the test setup, so `lg` never
    // matches — the regime Sidebar's own trigger is CSS-hidden in too.
    renderHeader()
    expect(screen.getByRole('button', { name: 'Conta' })).toBeInTheDocument()
  })

  // Two mounted surfaces stay subscribed to the same URL state, so one click would
  // drive both roots.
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

  it('opens the superuser tip from the keyboard', async () => {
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
    authState.userIsSuperuser = true
    try {
      renderHeader()
      const chip = screen.getByRole('button', { name: /superusuário/ })
      chip.focus()
      await userEvent.keyboard('{Enter}')
      expect(chip).toHaveAttribute('aria-expanded', 'true')
    } finally {
      authState.userIsSuperuser = false
      matchMediaSpy.mockRestore()
    }
  })
})
