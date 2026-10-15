import { useState } from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import { HeaderActionOverlay } from './HeaderActionOverlay'
import { AppSelect } from './AppSelect'
import { PageHeaderProvider, useHeaderOverlay } from '@/components/layout/PageHeaderContext'

// matchMedia is stubbed to no-match, so useBreakpointValue resolves to base unless
// a test overrides it.
function mockWide() {
  return vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: true,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }))
}

// A viewport of the given width: min-width queries match up to it, in px or (r)em.
function mockViewport(width: number) {
  return vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => {
    const m = /min-width:\s*([\d.]+)(px|r?em)/.exec(query)
    const min = m ? Number(m[1]) * (m[2] === 'px' ? 1 : 16) : 0
    return {
      matches: min <= width,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }
  })
}

function renderOverlay(props: { inlineFrom?: 'md' | 'lg' | 'xl' } = {}) {
  return render(
    <ChakraProvider value={defaultSystem}>
      <PageHeaderProvider>
        <HeaderActionOverlay icon={<span>icon</span>} label="Search users" closeLabel="Close" {...props}>
          <input aria-label="control" />
        </HeaderActionOverlay>
      </PageHeaderProvider>
    </ChakraProvider>,
  )
}

// Two overlays in one provider — the shape the grids actually render.
function renderTwoOverlays() {
  return render(
    <ChakraProvider value={defaultSystem}>
      <PageHeaderProvider>
        <HeaderActionOverlay icon={<span>icon</span>} label="Search users" closeLabel="Close">
          <input aria-label="search control" />
        </HeaderActionOverlay>
        <HeaderActionOverlay icon={<span>icon</span>} label="Filter by partner" closeLabel="Close">
          <input aria-label="filter control" />
        </HeaderActionOverlay>
      </PageHeaderProvider>
    </ChakraProvider>,
  )
}

// Stands in for Header's inert/aria-hidden consumer, so the unmount test can assert
// on it without the whole Header.
function OpenStateProbe() {
  const { openOverlayId } = useHeaderOverlay()
  const isOpen = openOverlayId !== null
  return (
    <div data-testid="probe" aria-hidden={isOpen || undefined}>
      {isOpen ? 'covered' : 'interactive'}
    </div>
  )
}

// Real overlays unmount on navigation, not only through their own close button —
// a sibling removes this one to reproduce that.
function UnmountHarness() {
  const [mounted, setMounted] = useState(true)
  return (
    <PageHeaderProvider>
      <OpenStateProbe />
      {mounted && (
        <HeaderActionOverlay icon={<span>icon</span>} label="Search users" closeLabel="Close">
          <input aria-label="control" />
        </HeaderActionOverlay>
      )}
      <button onClick={() => setMounted(false)}>Navigate away</button>
    </PageHeaderProvider>
  )
}

describe('HeaderActionOverlay', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders children inline at `md` and up, with no trigger', () => {
    const spy = mockWide()
    renderOverlay()
    expect(screen.getByLabelText('control')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Search users' })).not.toBeInTheDocument()
    spy.mockRestore()
  })

  it('stays collapsed below its own inlineFrom breakpoint', () => {
    const spy = mockViewport(1024)
    renderOverlay({ inlineFrom: 'xl' })
    expect(screen.getByRole('button', { name: 'Search users' })).toBeInTheDocument()
    expect(screen.queryByLabelText('control')).not.toBeInTheDocument()
    spy.mockRestore()
  })

  it('goes inline once the viewport reaches inlineFrom', () => {
    const spy = mockViewport(1280)
    renderOverlay({ inlineFrom: 'xl' })
    expect(screen.getByLabelText('control')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Search users' })).not.toBeInTheDocument()
    spy.mockRestore()
  })

  it('renders only the icon trigger below `md`', () => {
    renderOverlay()
    expect(screen.getByRole('button', { name: 'Search users' })).toBeInTheDocument()
    expect(screen.queryByLabelText('control')).not.toBeInTheDocument()
  })

  it('marks the trigger collapsed via aria-expanded until activated', () => {
    renderOverlay()
    expect(screen.getByRole('button', { name: 'Search users' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('reveals the children and focuses the control when the trigger is clicked', () => {
    renderOverlay()
    fireEvent.click(screen.getByRole('button', { name: 'Search users' }))
    expect(screen.getByRole('button', { name: 'Search users' })).toHaveAttribute('aria-expanded', 'true')
    const control = screen.getByLabelText('control')
    expect(control).toBeInTheDocument()
    expect(control).toHaveFocus()
  })

  it('hides the children again on Escape', () => {
    renderOverlay()
    fireEvent.click(screen.getByRole('button', { name: 'Search users' }))
    fireEvent.keyDown(screen.getByLabelText('control'), { key: 'Escape' })
    expect(screen.queryByLabelText('control')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Search users' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('lets Escape close an open select inside the panel without closing the panel', async () => {
    const user = userEvent.setup()
    render(
      <ChakraProvider value={defaultSystem}>
        <PageHeaderProvider>
          <HeaderActionOverlay icon={<span>icon</span>} label="Filter" closeLabel="Close">
            <AppSelect value="" onValueChange={() => {}} label="Brand" placeholder="All" options={[{ label: 'Acme', value: 'acme' }]} />
          </HeaderActionOverlay>
        </PageHeaderProvider>
      </ChakraProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    await user.click(screen.getByRole('combobox'))
    await screen.findByRole('option', { name: 'Acme' })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('option', { name: 'Acme' })).not.toBeInTheDocument())
    expect(screen.getByRole('combobox')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Filter' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('hides the children again via the close button and returns focus to the trigger', () => {
    renderOverlay()
    const trigger = screen.getByRole('button', { name: 'Search users' })
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByLabelText('control')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('opening one overlay closes another that was already open', () => {
    renderTwoOverlays()
    const searchTrigger = screen.getByRole('button', { name: 'Search users' })
    const filterTrigger = screen.getByRole('button', { name: 'Filter by partner' })

    fireEvent.click(searchTrigger)
    expect(screen.getByLabelText('search control')).toBeInTheDocument()

    fireEvent.click(filterTrigger)
    expect(screen.queryByLabelText('search control')).not.toBeInTheDocument()
    expect(screen.getByLabelText('filter control')).toBeInTheDocument()
    expect(searchTrigger).toHaveAttribute('aria-expanded', 'false')
    expect(filterTrigger).toHaveAttribute('aria-expanded', 'true')
  })

  // jsdom does not implement inert's focus blocking, so this asserts the attributes
  // a real browser acts on rather than the behaviour.
  it('marks the sibling trigger inert and aria-hidden while a panel is open', () => {
    renderTwoOverlays()
    const searchTrigger = screen.getByRole('button', { name: 'Search users' })
    const filterTrigger = screen.getByRole('button', { name: 'Filter by partner' })

    fireEvent.click(searchTrigger)

    expect(filterTrigger).toHaveAttribute('inert')
    expect(filterTrigger).toHaveAttribute('aria-hidden', 'true')
    // The open overlay's own trigger is not the thing covering it — it
    // must stay reachable/uninert.
    expect(searchTrigger).not.toHaveAttribute('inert')
  })

  it('clears the shared open state when an expanded overlay unmounts, so the rest of the header stops being inert', () => {
    render(
      <ChakraProvider value={defaultSystem}>
        <UnmountHarness />
      </ChakraProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Search users' }))
    expect(screen.getByTestId('probe')).toHaveAttribute('aria-hidden', 'true')

    // Simulates navigating away while the panel is still open — the overlay
    // unmounts without ever calling its own close().
    fireEvent.click(screen.getByRole('button', { name: 'Navigate away' }))

    expect(screen.getByTestId('probe')).not.toHaveAttribute('aria-hidden')
  })
})
