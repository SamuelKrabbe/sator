import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import { HeaderActionOverlay } from './HeaderActionOverlay'
import { PageHeaderProvider } from '@/components/layout/PageHeaderContext'

// matchMedia is stubbed to matches:false in src/test/setup.ts, so
// useBreakpointValue resolves to the `base` branch (below `md`) unless a
// test overrides it — same mechanism Header.test.tsx uses for `lg`.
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

function renderOverlay() {
  return render(
    <ChakraProvider value={defaultSystem}>
      <PageHeaderProvider>
        <HeaderActionOverlay icon={<span>icon</span>} label="Search users" closeLabel="Close">
          <input aria-label="control" />
        </HeaderActionOverlay>
      </PageHeaderProvider>
    </ChakraProvider>,
  )
}

// Two overlays sharing one PageHeaderProvider — the shape BrandsGrid and
// PartnersGrid actually render (search trigger + filter trigger side by
// side in the same header).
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

  // jsdom (and this project's @testing-library/user-event) does not
  // implement `inert`'s actual focus-blocking behaviour, so this can't
  // assert that Tab skips the covered trigger the way a real browser
  // would. It asserts the attributes a real browser acts on are present
  // instead — `inert` for focus/tab removal, `aria-hidden` as the explicit
  // fallback for AT that only honours that attribute.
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
})
