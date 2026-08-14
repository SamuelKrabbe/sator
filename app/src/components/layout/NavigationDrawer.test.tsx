import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { NavigationDrawer } from './NavigationDrawer'
import { NAV_ITEMS } from '@/constants/navigation'
import { system } from '@/theme'
import { glyphOf, glyphInLink } from '@/test/glyph'

function renderDrawer(activePath: string) {
  return render(
    <ChakraProvider value={system}>
      <MemoryRouter>
        <NavigationDrawer items={NAV_ITEMS} activePath={activePath} />
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('NavigationDrawer', () => {
  it('renders a link for every nav item', () => {
    renderDrawer('/')
    const links = screen.getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/comparison', '/', '/cultivars'])
  })

  it('gives every link an accessible name from the dictionary', () => {
    renderDrawer('/')
    expect(screen.getByRole('link', { name: 'Calculadora' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cultivares' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Comparação' })).toBeInTheDocument()
  })

  it('marks only the active path with aria-current', () => {
    renderDrawer('/comparison')
    expect(screen.getByRole('link', { name: 'Comparação' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Calculadora' })).not.toHaveAttribute('aria-current')
  })

  it('fills the active destination glyph and outlines the rest', () => {
    renderDrawer('/comparison')
    const comparison = NAV_ITEMS.find((i) => i.path === '/comparison')!
    const calculator = NAV_ITEMS.find((i) => i.path === '/')!
    expect(glyphInLink('Comparação')).toBe(glyphOf(comparison.iconActive))
    expect(glyphInLink('Calculadora')).toBe(glyphOf(calculator.icon))
  })

  it('labels the navigation landmark', () => {
    renderDrawer('/')
    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument()
  })
})
