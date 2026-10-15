import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import { Header } from './Header'

vi.mock('@/components/layout/AccountSurface', () => ({
  AccountSurface: ({ trigger }: { trigger: React.ReactNode }) => <div>{trigger}</div>,
}))
vi.mock('@/features/images', () => ({ useImageURL: () => ({ url: null }) }))
vi.mock('@/features/auth', () => ({ useAuth: () => ({ brand: { name: 'Boa Vista', logo_image_id: null } }) }))

declare const __APP_NAME__: string

describe('Header', () => {
  // No LanguageProvider: detectLanguage reads jsdom's en-US, while the context
  // default is pt.
  it('renders exactly one trailing control, the account trigger', () => {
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
})
