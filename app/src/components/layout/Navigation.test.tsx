import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { Navigation } from './Navigation'
import { system } from '@/theme'

describe('Navigation', () => {
  // O matchMedia é stub sem match, então isto verifica um landmark de navegação real, não
  // três escondidos por CSS.
  it('renders exactly one navigation landmark', () => {
    render(
      <ChakraProvider value={system}>
        <MemoryRouter initialEntries={['/cultivars']}>
          <Navigation />
        </MemoryRouter>
      </ChakraProvider>,
    )
    expect(screen.getAllByRole('navigation')).toHaveLength(1)
    expect(screen.getAllByRole('link')).toHaveLength(3)
    expect(screen.getByRole('link', { name: 'Cultivares' })).toHaveAttribute('aria-current', 'page')
  })
})
