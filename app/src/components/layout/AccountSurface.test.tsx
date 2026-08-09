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
  }: {
    pane: string
    onPaneChange: (p: string) => void
    onOpenSupport: () => void
  }) => (
    <div>
      <span data-testid="pane">{pane}</span>
      <button onClick={() => onPaneChange('theme')}>to theme</button>
      <button onClick={() => onPaneChange('root')}>to root</button>
      <button onClick={onOpenSupport}>open support</button>
    </div>
  ),
}))

vi.mock('@/features/feedback', () => ({
  FeedbackDialog: ({ open }: { open: boolean }) => <div data-testid="feedback-open">{String(open)}</div>,
}))

// jsdom reports no media-query match, so useBreakpointValue always resolves
// to 'base' (the drawer) — this override forces the popover branch for the
// one test below that needs it, without disturbing the real resolution the
// other tests rely on.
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
    // Regression guard: Popover.Trigger's asChild merges handlers (callAll)
    // with its own internal click-to-open, so a trigger with its own onClick
    // fires open() twice — two pushes for one click, and a dead first
    // back-button press. router.subscribe only exists on a data router, so
    // this test opts into RouterProvider instead of the declarative
    // MemoryRouter the other tests use.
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
    // Regression guard: onPaneChange('root') is called both by the in-panel
    // back arrow and by selecting a value (this mock's "to root" button
    // stands in for either — both call the same prop). setPane used to push
    // unconditionally, so the return added a THIRD history entry on top of
    // open (push #1) and the forward pane change (push #2) — the next back
    // press then landed forward, back on the pane the user just left. The
    // fix pops the entry pushed on the way in, so one back press from here
    // must close the panel outright, not land back on the theme pane.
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
    // Regression guard: the original bug set supportOpen synchronously with
    // close(), so the dialog and the closing Drawer/Popover briefly shared
    // Ark's dismissable-layer stack — in a real browser the closing
    // surface's unmount then dismissed the just-opened dialog before it
    // ever painted. The fix defers the open to the surface's onExitComplete.
    //
    // What this asserts is the property, not the timing: the two layers must
    // never be on the stack at the same moment. An earlier version checked
    // that the dialog was still closed on the tick after the click, which
    // Chakra 3.36 broke without any behaviour changing — jsdom now settles
    // the exit inside userEvent's act flush, so the intermediate state is
    // never observable. The real invariant survives either way.
    renderSurface('/cultivars?account=root')
    await userEvent.click(screen.getByRole('button', { name: 'open support' }))

    await waitFor(() => expect(screen.getByTestId('feedback-open')).toHaveTextContent('true'))
    // The surface's own content is gone by the time the dialog is open.
    expect(screen.queryByRole('button', { name: 'open support' })).not.toBeInTheDocument()
  })

  // Kept last in the file: forcing the reopen to happen before jsdom's
  // (near-instant, no real animation) exit settles requires firing both
  // clicks with fireEvent instead of userEvent's act-wrapped, awaited clicks
  // — awaiting between them lets onExitComplete run first and defeats the
  // "before it settles" premise entirely. That leaves the machine's internal
  // scheduling in a state later tests should not have to share.
  it('clears the pending-support flag on reopen, so a later close does not fire support unbidden', async () => {
    // Regression guard: the flag used to be cleared only in onExitComplete.
    // Reopening the surface before the exit settles (Suporte, then the
    // trigger again before the animation finishes) meant onExitComplete for
    // that close might never fire, leaving the flag stranded — the NEXT
    // unrelated close (Escape, backdrop tap) would then open the feedback
    // dialog unbidden. The fix clears the flag on every open, not just on
    // exit-complete.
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
