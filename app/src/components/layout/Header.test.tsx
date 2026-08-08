import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import { Header } from './Header'

vi.mock('@/components/layout/AccountSurface', () => ({
  AccountSurface: ({ trigger }: { trigger: React.ReactNode }) => <div>{trigger}</div>,
}))
vi.mock('@/features/images', () => ({ useImageURL: () => ({ url: null }) }))
vi.mock('@/features/auth', () => ({ useAuth: () => ({ brand: { name: 'Boa Vista', logo_image_id: null } }) }))

describe('Header', () => {
  // No LanguageProvider here, matching NavigationBar/Rail/Drawer's tests:
  // LanguageProvider's detectLanguage() reads navigator.language, which
  // jsdom defaults to en-US, making the assertions below environment-
  // dependent. useLanguage()'s context default is hardcoded to pt.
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
})
