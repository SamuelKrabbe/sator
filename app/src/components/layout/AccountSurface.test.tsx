import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import { AccountSurface } from './AccountSurface'

vi.mock('@/features/auth', () => ({
  AccountPanel: ({
    pane,
    onPaneChange,
    onOpenSupport,
    onInstall,
  }: {
    pane: string
    onPaneChange: (p: string) => void
    onOpenSupport: () => void
    onInstall: () => void
  }) => (
    <div>
      <span data-testid="pane">{pane}</span>
      <button onClick={() => onPaneChange('theme')}>to theme</button>
      <button onClick={() => onPaneChange('root')}>to root</button>
      <button onClick={onOpenSupport}>open support</button>
      <button onClick={onInstall}>install</button>
    </div>
  ),
}))

const { requestInstallMock, installState } = vi.hoisted(() => ({
  requestInstallMock: vi.fn(),
  installState: { availability: 'prompt' as 'prompt' | 'ios' | null },
}))

vi.mock('@/features/install', () => ({
  useInstall: () => ({ availability: installState.availability, iosStepsOpen: false }),
  requestInstall: requestInstallMock,
}))

vi.mock('@/features/feedback', () => ({
  FeedbackDialog: ({ open }: { open: boolean }) => <div data-testid="feedback-open">{String(open)}</div>,
}))

// jsdom resolves every breakpoint to base, so the popover branch needs forcing for
// the one test that covers it.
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
  installState.availability = 'prompt'
  requestInstallMock.mockClear()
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

  // The same sheet as the cultivar and comparison ones, so it leaves the same way.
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

  it('opens straight onto the Novidades pane from the URL', () => {
    renderSurface('/cultivars?account=whatsNew')
    expect(screen.getByTestId('pane')).toHaveTextContent('whatsNew')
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
    // asChild merges onClick with its own open, so a trigger carrying one pushes twice
    // and the first back press is dead. Needs a data router for router.subscribe.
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
    // The return to root pops the entry it pushed; pushing a third landed the next
    // back press forward, on the pane the user just left.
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

  it('does not open the feedback dialog until the closing surface has finished its exit', async () => {
    // The two layers must never share Ark's stack: the closing surface's unmount
    // dismissed the just-opened dialog. Asserts the property, not the timing.
    renderSurface('/cultivars?account=root')
    await userEvent.click(screen.getByRole('button', { name: 'open support' }))

    await waitFor(() => expect(screen.getByTestId('feedback-open')).toHaveTextContent('true'))
    // The surface's own content is gone by the time the dialog is open.
    expect(screen.queryByRole('button', { name: 'open support' })).not.toBeInTheDocument()
  })

  it('asks for the browser install dialog straight away', async () => {
    renderSurface('/cultivars?account=root')
    await userEvent.click(screen.getByRole('button', { name: 'install' }))
    expect(requestInstallMock).toHaveBeenCalledTimes(1)
  })

  it('opens the iOS steps only after the closing surface has finished its exit', async () => {
    installState.availability = 'ios'
    renderSurface('/cultivars?account=root')
    await userEvent.click(screen.getByRole('button', { name: 'install' }))

    await waitFor(() => expect(requestInstallMock).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('button', { name: 'install' })).not.toBeInTheDocument()
  })

  // Last in the file: fireEvent is needed to beat the exit settling, which leaves
  // scheduling state later tests should not inherit.
  it('clears the pending-support flag on reopen, so a later close does not fire support unbidden', async () => {
    // The flag clears on open, not only on exit-complete: a mid-exit reopen may never
    // fire it, and the next unrelated close would open the dialog unbidden.
    renderSurface('/cultivars?account=root')
    fireEvent.click(screen.getByRole('button', { name: 'open support' }))
    fireEvent.click(screen.getByRole('button', { name: 'open account' }))

    expect(screen.getByTestId('feedback-open')).toHaveTextContent('false')
    // Give a queued onExitComplete from the original close every chance to
    // fire; it must not flip the dialog open now that the reopen cleared it.
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)))
    expect(screen.getByTestId('feedback-open')).toHaveTextContent('false')
  })
})
