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
  it('renders a link for every nav item, including profile', () => {
    renderNav('/')
    const links = screen.getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/', '/cultivars', '/comparison', '/profile'])
  })

  it('gives every link an accessible name from the dictionary', () => {
    renderNav('/')
    expect(screen.getByRole('link', { name: 'Calculadora' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cultivares' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Comparação' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Perfil' })).toBeInTheDocument()
  })

  it('marks only the current route with aria-current', () => {
    renderNav('/cultivars')
    expect(screen.getByRole('link', { name: 'Cultivares' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Calculadora' })).not.toHaveAttribute('aria-current')
  })

  it('labels the navigation landmark', () => {
    renderNav('/')
    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument()
  })
})
