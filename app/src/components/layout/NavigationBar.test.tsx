import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { NavigationBar } from './NavigationBar'
import { NAV_ITEMS } from '@/constants/navigation'
import { system } from '@/theme'
import { glyphOf, glyphInLink } from '@/test/glyph'

function renderBar(activePath: string) {
  return render(
    <ChakraProvider value={system}>
      <MemoryRouter>
        <NavigationBar items={NAV_ITEMS} activePath={activePath} />
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('NavigationBar', () => {
  it('renders a link for every nav item', () => {
    renderBar('/')
    const links = screen.getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/', '/cultivars', '/comparison'])
  })

  it('gives every link an accessible name from the dictionary', () => {
    renderBar('/')
    expect(screen.getByRole('link', { name: 'Calculadora' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cultivares' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Comparação' })).toBeInTheDocument()
  })

  it('marks only the active path with aria-current', () => {
    renderBar('/cultivars')
    expect(screen.getByRole('link', { name: 'Cultivares' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Calculadora' })).not.toHaveAttribute('aria-current')
  })

  it('fills the active destination glyph and outlines the rest', () => {
    renderBar('/cultivars')
    const cultivars = NAV_ITEMS.find((i) => i.path === '/cultivars')!
    const calculator = NAV_ITEMS.find((i) => i.path === '/')!
    expect(glyphInLink('Cultivares')).toBe(glyphOf(cultivars.iconActive))
    expect(glyphInLink('Calculadora')).toBe(glyphOf(calculator.icon))
  })

  it('labels the navigation landmark', () => {
    renderBar('/')
    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument()
  })
})
