import { describe, it, expect, vi } from 'vitest'
import { render as rtlRender, screen } from '@testing-library/react'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import { PageHeaderProvider, usePageHeader, usePageHeaderTitle, PageActions, PAGE_ACTIONS_SLOT_ID } from './PageHeaderContext'

// PageActions ramifica por breakpoint do Chakra, então todo render precisa do system.
const render = (ui: React.ReactElement) => rtlRender(ui, { wrapper: ({ children }) => <ChakraProvider value={defaultSystem}>{children}</ChakraProvider> })

function HeaderProbe() {
  const titleKey = usePageHeaderTitle()
  return (
    <div>
      <span data-testid="title">{titleKey ?? 'none'}</span>
      <div id={PAGE_ACTIONS_SLOT_ID} data-testid="slot" />
    </div>
  )
}

function Page({ titleKey }: { titleKey: 'pageTitles.users' | null }) {
  usePageHeader(titleKey)
  return (
    <PageActions>
      <button>Novo usuário</button>
    </PageActions>
  )
}

describe('PageHeaderContext', () => {
  it('starts with no title', () => {
    render(
      <PageHeaderProvider>
        <HeaderProbe />
      </PageHeaderProvider>,
    )
    expect(screen.getByTestId('title')).toHaveTextContent('none')
  })

  it('publishes a page title', () => {
    render(
      <PageHeaderProvider>
        <HeaderProbe />
        <Page titleKey="pageTitles.users" />
      </PageHeaderProvider>,
    )
    expect(screen.getByTestId('title')).toHaveTextContent('pageTitles.users')
  })

  it('clears the title when the page unmounts', () => {
    const { rerender } = render(
      <PageHeaderProvider>
        <HeaderProbe />
        <Page titleKey="pageTitles.users" />
      </PageHeaderProvider>,
    )
    rerender(
      <PageHeaderProvider>
        <HeaderProbe />
      </PageHeaderProvider>,
    )
    expect(screen.getByTestId('title')).toHaveTextContent('none')
  })

  it('portals actions into the header slot', () => {
    render(
      <PageHeaderProvider>
        <HeaderProbe />
        <Page titleKey="pageTitles.users" />
      </PageHeaderProvider>,
    )
    expect(screen.getByTestId('slot')).toContainElement(screen.getByRole('button', { name: 'Novo usuário' }))
  })

  it('renders actions in place as a toolbar from md, leaving the header slot empty', () => {
    const spy = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: true, media: query, onchange: null, addListener: () => {}, removeListener: () => {},
      addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }))
    render(
      <PageHeaderProvider>
        <HeaderProbe />
        <Page titleKey="pageTitles.users" />
      </PageHeaderProvider>,
    )
    expect(screen.getByRole('button', { name: 'Novo usuário' })).toBeInTheDocument()
    expect(screen.getByTestId('slot')).toBeEmptyDOMElement()
    spy.mockRestore()
  })
})
