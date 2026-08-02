import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { MobileNav } from './MobileNav'
import { system } from '@/theme'

function renderNav(route: string) {
  return render(
    <ChakraProvider value={system}>
      <MemoryRouter initialEntries={[route]}>
        <MobileNav />
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('MobileNav', () => {
  it('renders every management destination and omits profile', () => {
    renderNav('/partners')
    const links = screen.getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/partners', '/brands', '/standards', '/cultivars', '/users',
    ])
  })

  it('gives every link an accessible name from the dictionary', () => {
    renderNav('/partners')
    expect(screen.getByRole('link', { name: 'Parceiros' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Marcas' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Padrões' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cultivares' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Usuários' })).toBeInTheDocument()
  })

  it('marks only the current route with aria-current', () => {
    renderNav('/brands')
    expect(screen.getByRole('link', { name: 'Marcas' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Parceiros' })).not.toHaveAttribute('aria-current')
  })

  it('labels the navigation landmark', () => {
    renderNav('/partners')
    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument()
  })
})
