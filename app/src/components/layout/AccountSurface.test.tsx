import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import { AccountSurface } from './AccountSurface'

vi.mock('@/features/auth', () => ({
  AccountPanel: ({ pane, onPaneChange }: { pane: string; onPaneChange: (p: string) => void }) => (
    <div>
      <span data-testid="pane">{pane}</span>
      <button onClick={() => onPaneChange('theme')}>to theme</button>
      <button onClick={() => onPaneChange('root')}>to root</button>
    </div>
  ),
}))

vi.mock('@/features/feedback', () => ({ FeedbackDialog: () => null }))

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="search">{location.search}</span>
}

function renderSurface(initialEntry = '/cultivars') {
  return render(
    <ChakraProvider value={defaultSystem}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AccountSurface trigger={<button>open account</button>} />
        <LocationProbe />
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('AccountSurface', () => {
  it('is closed with no param', () => {
    renderSurface()
    expect(screen.queryByTestId('pane')).not.toBeInTheDocument()
  })

  it('opens by writing account=root to the URL', async () => {
    renderSurface()
    await userEvent.click(screen.getByRole('button', { name: 'open account' }))
    expect(screen.getByTestId('search').textContent).toContain('account=root')
  })

  it('opens on the root pane when the param says root', () => {
    renderSurface('/cultivars?account=root')
    expect(screen.getByTestId('pane')).toHaveTextContent('root')
  })

  it('opens straight onto a detail pane from the URL', () => {
    renderSurface('/cultivars?account=theme')
    expect(screen.getByTestId('pane')).toHaveTextContent('theme')
  })

  it('treats an unknown param value as the root pane', () => {
    renderSurface('/cultivars?account=nonsense')
    expect(screen.getByTestId('pane')).toHaveTextContent('root')
  })

  it('writes the pane to the URL so back steps between panes', async () => {
    renderSurface('/cultivars?account=root')
    await userEvent.click(screen.getByRole('button', { name: 'to theme' }))
    expect(screen.getByTestId('search').textContent).toContain('account=theme')
  })

  it('preserves other search params', async () => {
    renderSurface('/cultivars?q=brachiaria')
    await userEvent.click(screen.getByRole('button', { name: 'open account' }))
    expect(screen.getByTestId('search').textContent).toContain('q=brachiaria')
  })
})
