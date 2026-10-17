import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { MobileNav } from './MobileNav'
import { system } from '@/theme'
import { NAV_ITEMS } from '@/constants/navigation'
import { glyphOf, glyphInLink } from '@/test/glyph'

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
  it('renders five destinations at most, leaving profile and users to the account panel', () => {
    renderNav('/partners')
    const links = screen.getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/partners', '/brands', '/codes', '/standards', '/cultivars',
    ])
  })

  it('gives every link an accessible name from the dictionary', () => {
    renderNav('/partners')
    expect(screen.getByRole('link', { name: 'Parceiros' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Marcas' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Códigos' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Padrões' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cultivares' })).toBeInTheDocument()
  })

  it('marks only the current route with aria-current', () => {
    renderNav('/brands')
    expect(screen.getByRole('link', { name: 'Marcas' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Parceiros' })).not.toHaveAttribute('aria-current')
  })

  it('keeps the parent destination active on its record pages, current only on the exact route', () => {
    renderNav('/partners/abc')
    const partners = screen.getByRole('link', { name: 'Parceiros' })
    expect(partners).toHaveAttribute('aria-current', 'true')
    expect(glyphInLink('Parceiros')).toBe(glyphOf(NAV_ITEMS.find((i) => i.path === '/partners')!.iconActive))
    expect(screen.getByRole('link', { name: 'Marcas' })).not.toHaveAttribute('aria-current')
  })

  it('does not match a destination whose path merely starts with another', () => {
    renderNav('/partnersX')
    expect(screen.getByRole('link', { name: 'Parceiros' })).not.toHaveAttribute('aria-current')
  })

  it('renders the sliding indicator inside the active destination only', () => {
    // One pill per bar, parented by the active link: two would cross-fade instead of
    // travelling.
    const { container } = renderNav('/brands')
    const pills = container.querySelectorAll('[style*="secondary-container"]')
    expect(pills).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Marcas' })).toContainElement(pills[0] as HTMLElement)
  })

  it('fills the active destination glyph and outlines the rest', () => {
    renderNav('/brands')
    const brands = NAV_ITEMS.find((i) => i.path === '/brands')!
    const partners = NAV_ITEMS.find((i) => i.path === '/partners')!
    expect(glyphInLink('Marcas')).toBe(glyphOf(brands.iconActive))
    expect(glyphInLink('Parceiros')).toBe(glyphOf(partners.icon))
  })

  it('labels the navigation landmark', () => {
    renderNav('/partners')
    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument()
  })
})
