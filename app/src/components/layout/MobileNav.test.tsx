import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { MobileNav } from './MobileNav'
import { NAV_ITEMS } from '@/constants/navigation'
import { system } from '@/theme'

describe('MobileNav', () => {
  it('renders a link for every nav item, including profile', () => {
    render(
      <ChakraProvider value={system}>
        <MemoryRouter>
          <MobileNav />
        </MemoryRouter>
      </ChakraProvider>,
    )

    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(NAV_ITEMS.length)
    expect(links.map((l) => l.getAttribute('href'))).toContain('/profile')
  })
})
