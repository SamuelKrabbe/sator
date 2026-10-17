import { describe, it, expect, vi, afterEach } from 'vitest'
import { render as rtlRender, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChakraProvider } from '@chakra-ui/react'
import { system } from '@/theme'
import { PageHeaderProvider, PageActions, PAGE_ACTIONS_SLOT_ID } from './PageHeaderContext'
import { CreateAction } from './CreateAction'

const render = (ui: React.ReactElement) => rtlRender(ui, { wrapper: ({ children }) => <ChakraProvider value={system}>{children}</ChakraProvider> })

function Page({ onClick = vi.fn(), disabled }: { onClick?: () => void; disabled?: boolean }) {
  return (
    <PageHeaderProvider>
      <div id={PAGE_ACTIONS_SLOT_ID} data-testid="slot" />
      <PageActions>
        <button>Buscar</button>
        <CreateAction label="Adicionar cultivar" onClick={onClick} disabled={disabled} />
      </PageActions>
    </PageHeaderProvider>
  )
}

function atMd() {
  return vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: true, media: query, onchange: null, addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  }))
}

describe('CreateAction', () => {
  afterEach(() => vi.restoreAllMocks())

  it('floats above the navigation bar below md, out of the app bar, named for screen readers', async () => {
    const onClick = vi.fn()
    render(<Page onClick={onClick} />)
    const fab = screen.getByRole('button', { name: 'Adicionar cultivar' })
    expect(screen.getByTestId('slot')).not.toContainElement(fab)
    expect(getComputedStyle(fab).position).toBe('fixed')
    await userEvent.click(fab)
    expect(onClick).toHaveBeenCalled()
  })

  it('is the labelled last button of the toolbar from md', () => {
    atMd()
    render(<Page />)
    const button = screen.getByRole('button', { name: 'Adicionar cultivar' })
    expect(button).toHaveTextContent('Adicionar cultivar')
    expect(getComputedStyle(button).position).not.toBe('fixed')
    expect(button.parentElement?.lastElementChild).toBe(button)
  })

  it('passes disabled through on both shapes', () => {
    const { unmount } = render(<Page disabled />)
    expect(screen.getByRole('button', { name: 'Adicionar cultivar' })).toBeDisabled()
    unmount()
    atMd()
    render(<Page disabled />)
    expect(screen.getByRole('button', { name: 'Adicionar cultivar' })).toBeDisabled()
  })
})
