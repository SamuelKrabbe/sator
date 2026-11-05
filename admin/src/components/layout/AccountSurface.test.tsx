import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, act, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import { AccountSurface } from './AccountSurface'

vi.mock('@/features/auth', () => ({
  AccountPanel: ({
    pane,
    onPaneChange,
    onClose,
  }: {
    pane: string
    onPaneChange: (p: string) => void
    onClose: () => void
  }) => (
    <div>
      <span data-testid="pane">{pane}</span>
      <button onClick={() => onPaneChange('theme')}>to theme</button>
      <button onClick={() => onPaneChange('root')}>to root</button>
      <Link to="/legal/privacy" onClick={onClose}>
        privacy
      </Link>
    </div>
  ),
}))

// O jsdom resolve todo breakpoint para base, então o ramo do popover precisa ser forçado no
// único teste que o cobre.
let breakpointOverride: 'drawer' | 'popover' | undefined

vi.mock('@chakra-ui/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@chakra-ui/react')>()
  return {
    ...actual,
    useBreakpointValue: (...args: Parameters<typeof actual.useBreakpointValue>) =>
      breakpointOverride ?? actual.useBreakpointValue(...args),
  }
})

beforeEach(() => {
  breakpointOverride = undefined
})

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

  // A mesma folha do app/, então sai do mesmo jeito.
  it('on a phone, claims a downward drag as the other sheets do', () => {
    renderSurface('/cultivars?account=root')
    const sheet = screen.getByRole('dialog')
    const touch = (type: 'touchstart' | 'touchmove', clientY: number) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'touches', { value: [{ clientY }] })
      sheet.dispatchEvent(event)
      return event
    }

    touch('touchstart', 500)
    expect(touch('touchmove', 540).defaultPrevented).toBe(true)
    expect(screen.queryByRole('button', { name: /fechar|close/i })).not.toBeInTheDocument()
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

  it('opens the popover trigger with exactly one navigation, not a duplicate history push', async () => {
    // asChild mescla o onClick com o próprio open, então um trigger com handler empilha duas vezes
    // e o primeiro voltar não faz nada. Precisa de data router para o router.subscribe.
    breakpointOverride = 'popover'
    const router = createMemoryRouter(
      [
        {
          path: '/cultivars',
          element: (
            <>
              <AccountSurface trigger={<button>open account</button>} />
              <LocationProbe />
            </>
          ),
        },
      ],
      { initialEntries: ['/cultivars'] },
    )
    let navigations = 0
    router.subscribe(() => {
      navigations += 1
    })

    render(
      <ChakraProvider value={defaultSystem}>
        <RouterProvider router={router} />
      </ChakraProvider>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'open account' }))

    expect(navigations).toBe(1)
    expect(router.state.location.search).toContain('account=root')
  })

  it('returns from a detail pane to root as a pop, not a push, over the select-a-value path', async () => {
    // A volta à raiz remove a entrada que empilhou; empilhar uma terceira levava o próximo voltar
    // para a frente, ao painel que o usuário acabou de deixar.
    const router = createMemoryRouter(
      [
        {
          path: '/cultivars',
          element: (
            <>
              <AccountSurface trigger={<button>open account</button>} />
              <LocationProbe />
            </>
          ),
        },
      ],
      { initialEntries: ['/cultivars'] },
    )

    render(
      <ChakraProvider value={defaultSystem}>
        <RouterProvider router={router} />
      </ChakraProvider>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'open account' }))
    expect(router.state.location.search).toContain('account=root')

    await userEvent.click(screen.getByRole('button', { name: 'to theme' }))
    expect(router.state.location.search).toContain('account=theme')

    await userEvent.click(screen.getByRole('button', { name: 'to root' }))
    expect(router.state.location.search).toContain('account=root')

    await act(() => router.navigate(-1))
    expect(router.state.location.search).toBe('')
  })
})

// Voltar após fechar cai na página anterior à superfície, nunca a reabre: um fechamento que
// empilhava deixava a entrada aberta logo atrás.
describe('AccountSurface closing and the history stack', () => {
  function renderHistory(entries: string[]) {
    const router = createMemoryRouter(
      [
        {
          path: '*',
          element: (
            <>
              <AccountSurface trigger={<button>open account</button>} />
              <LocationProbe />
            </>
          ),
        },
      ],
      { initialEntries: entries, initialIndex: entries.length - 1 },
    )
    render(
      <ChakraProvider value={defaultSystem}>
        <RouterProvider router={router} />
      </ChakraProvider>,
    )
    return router
  }

  const href = (router: ReturnType<typeof createMemoryRouter>) =>
    router.state.location.pathname + router.state.location.search

  it('pops the entry it pushed on close, so back goes to the page before', async () => {
    const router = renderHistory(['/home', '/cultivars'])
    await userEvent.click(screen.getByRole('button', { name: 'open account' }))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(href(router)).toBe('/cultivars'))

    await act(() => router.navigate(-1))
    expect(href(router)).toBe('/home')
  })

  it('pops every pane it pushed on close from a detail pane', async () => {
    const router = renderHistory(['/home', '/cultivars'])
    await userEvent.click(screen.getByRole('button', { name: 'open account' }))
    await userEvent.click(screen.getByRole('button', { name: 'to theme' }))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(href(router)).toBe('/cultivars'))

    await act(() => router.navigate(-1))
    expect(href(router)).toBe('/home')
  })

  it('replaces a cold-loaded open entry rather than popping past it', async () => {
    const router = renderHistory(['/home', '/cultivars?account=root'])
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(href(router)).toBe('/cultivars'))

    await act(() => router.navigate(-1))
    expect(href(router)).toBe('/home')
  })

  it('closes a cold-loaded surface even after pushing a pane over it', async () => {
    const router = renderHistory(['/home', '/cultivars?account=root'])
    await userEvent.click(screen.getByRole('button', { name: 'to theme' }))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(href(router)).toBe('/cultivars'))
    await waitFor(() => expect(screen.queryByTestId('pane')).not.toBeInTheDocument())

    await act(() => router.navigate(-1))
    expect(href(router)).toBe('/home')
  })

  it('still steps back between panes with the history back', async () => {
    const router = renderHistory(['/home', '/cultivars'])
    await userEvent.click(screen.getByRole('button', { name: 'open account' }))
    await userEvent.click(screen.getByRole('button', { name: 'to theme' }))

    await act(() => router.navigate(-1))
    expect(href(router)).toBe('/cultivars?account=root')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(href(router)).toBe('/cultivars'))
    await act(() => router.navigate(-1))
    expect(href(router)).toBe('/home')
  })

  it('lets a link in the panel navigate, with back returning to the surface it left', async () => {
    const router = renderHistory(['/home', '/cultivars'])
    await userEvent.click(screen.getByRole('button', { name: 'open account' }))
    await userEvent.click(screen.getByRole('link', { name: 'privacy' }))
    expect(href(router)).toBe('/legal/privacy')

    await act(() => router.navigate(-1))
    expect(href(router)).toBe('/cultivars?account=root')
  })
})
