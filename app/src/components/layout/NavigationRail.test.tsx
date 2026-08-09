import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { NavigationRail } from './NavigationRail'
import { NAV_ITEMS } from '@/constants/navigation'
import { system } from '@/theme'
import { glyphOf, glyphInLink } from '@/test/glyph'

function renderRail(activePath: string) {
  return render(
    <ChakraProvider value={system}>
      <MemoryRouter>
        <NavigationRail items={NAV_ITEMS} activePath={activePath} />
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('NavigationRail', () => {
  it('renders a link for every nav item', () => {
    renderRail('/')
    const links = screen.getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/', '/cultivars', '/comparison'])
  })

  it('gives every link an accessible name from the dictionary', () => {
    renderRail('/')
    expect(screen.getByRole('link', { name: 'Calculadora' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cultivares' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Comparação' })).toBeInTheDocument()
  })

  it('marks only the active path with aria-current', () => {
    renderRail('/comparison')
    expect(screen.getByRole('link', { name: 'Comparação' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Cultivares' })).not.toHaveAttribute('aria-current')
  })

  it('fills the active destination glyph and outlines the rest', () => {
    renderRail('/comparison')
    const comparison = NAV_ITEMS.find((i) => i.path === '/comparison')!
    const cultivars = NAV_ITEMS.find((i) => i.path === '/cultivars')!
    expect(glyphInLink('Comparação')).toBe(glyphOf(comparison.iconActive))
    expect(glyphInLink('Cultivares')).toBe(glyphOf(cultivars.icon))
  })

  it('labels the navigation landmark', () => {
    renderRail('/')
    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument()
  })
})
