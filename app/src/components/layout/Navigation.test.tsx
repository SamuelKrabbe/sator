import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { Navigation } from './Navigation'
import { system } from '@/theme'

describe('Navigation', () => {
  // src/test/setup.ts stubs matchMedia to matches:false, so
  // useBreakpointValue resolves to the base entry — the bar. This asserts the
  // selection is real: exactly one nav landmark, never three hidden by CSS.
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
