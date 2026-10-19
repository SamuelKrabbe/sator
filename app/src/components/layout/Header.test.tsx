import { beforeEach, describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import { CHANGELOG } from '@/features/whatsNew'
import { Header } from './Header'

vi.mock('@/components/layout/AccountSurface', () => ({
  AccountSurface: ({ trigger }: { trigger: React.ReactNode }) => <div>{trigger}</div>,
}))
vi.mock('@/features/images', () => ({ useImageURL: () => ({ url: null }) }))
vi.mock('@/features/auth', () => ({ useAuth: () => ({ brand: { name: 'Boa Vista', logo_image_id: null } }) }))

declare const __APP_NAME__: string

function renderHeader(path = '/') {
  return render(
    <ChakraProvider value={defaultSystem}>
      <MemoryRouter initialEntries={[path]}>
        <Header />
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('Header', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('whatsNewSeen', CHANGELOG[0].id)
    localStorage.setItem('newFeatures', JSON.stringify({ history: { firstShownAt: 1, used: true } }))
  })

  // No LanguageProvider: detectLanguage reads jsdom's en-US, while the context
  // default is pt.
  it('keeps the account trigger as the last control, with no theme or language buttons', () => {
    render(
      <ChakraProvider value={defaultSystem}>
        <MemoryRouter>
          <Header />
        </MemoryRouter>
      </ChakraProvider>,
    )
    expect(screen.getByRole('button', { name: 'Conta' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Toggle color mode|Tema/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Idioma' })).not.toBeInTheDocument()
  })

  it('shows the history button on the calculator route only', () => {
    const { unmount } = render(
      <ChakraProvider value={defaultSystem}>
        <MemoryRouter initialEntries={['/']}>
          <Header />
        </MemoryRouter>
      </ChakraProvider>,
    )
    expect(screen.getByRole('button', { name: 'Histórico' })).toBeEnabled()
    unmount()

    render(
      <ChakraProvider value={defaultSystem}>
        <MemoryRouter initialEntries={['/comparison']}>
          <Header />
        </MemoryRouter>
      </ChakraProvider>,
    )
    expect(screen.queryByRole('button', { name: 'Histórico' })).not.toBeInTheDocument()
  })

  it('opens the app-name tip from the keyboard', async () => {
    render(
      <ChakraProvider value={defaultSystem}>
        <MemoryRouter>
          <Header />
        </MemoryRouter>
      </ChakraProvider>,
    )
    await userEvent.tab()
    const trigger = document.activeElement
    expect(trigger).toHaveTextContent(__APP_NAME__)
    await userEvent.keyboard('{Enter}')
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
  })

  it('puts a dot on the account avatar, and the news in its name, while there is news unseen', () => {
    localStorage.removeItem('whatsNewSeen')
    const { container } = renderHeader()

    expect(screen.getByRole('button', { name: 'Conta, há novidades' })).toBeInTheDocument()
    expect(container.querySelector('[data-unseen-dot]')).toBeInTheDocument()
  })

  it('shows neither once the news has been seen', () => {
    const { container } = renderHeader()

    expect(screen.getByRole('button', { name: 'Conta' })).toBeInTheDocument()
    expect(container.querySelector('[data-unseen-dot]')).toBeNull()
  })

  it('marks the history button as new for a seller who has not used it, until they open it', async () => {
    localStorage.setItem('newFeatures', '{}')
    const { container } = renderHeader()

    expect(container.querySelector('[data-new-badge="history"]')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Histórico' }))

    expect(container.querySelector('[data-new-badge="history"]')).toBeNull()
  })
})
