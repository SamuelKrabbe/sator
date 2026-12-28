import { afterEach, describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { Navigation } from './Navigation'
import { system } from '@/theme'
import { stubWideWindow } from '@/test/wideWindow'

function hrefs() {
  render(
    <ChakraProvider value={system}>
      <MemoryRouter>
        <Navigation />
      </MemoryRouter>
    </ChakraProvider>,
  )
  return screen.getAllByRole('link').map((link) => link.getAttribute('href'))
}

describe('Navigation order', () => {
  let restore = () => { }
  afterEach(() => restore())

  it('keeps the calculator in the middle of the bar, under the thumb', () => {
    expect(hrefs()).toEqual(['/comparison', '/', '/cultivars'])
  })

  it('starts the rail with the calculator, since a rail reads from the top', () => {
    restore = stubWideWindow()
    expect(hrefs()).toEqual(['/', '/comparison', '/cultivars'])
  })
})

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
