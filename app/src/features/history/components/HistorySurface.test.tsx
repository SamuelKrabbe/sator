import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, RouterProvider, createMemoryRouter } from 'react-router-dom'
import { act, render, screen, userEvent, waitFor } from '@/test/utils'
import { HistorySurface } from './HistorySurface'

vi.mock('./HistorySheet', () => ({
  HistorySheet: ({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) =>
    open ? (
      <div>
        history sheet
        <button onClick={() => onOpenChange(false)}>dismiss</button>
      </div>
    ) : null,
}))

beforeEach(() => localStorage.clear())

function renderSurface(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <HistorySurface />
    </MemoryRouter>,
  )
}

describe('HistorySurface new-feature mark', () => {
  it('rides the history button as a dot until the sheet is opened', async () => {
    const { container } = renderSurface()

    expect(container.querySelector('[data-new-badge="history"]')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Histórico' }))

    expect(await screen.findByText('history sheet')).toBeInTheDocument()
    expect(container.querySelector('[data-new-badge="history"]')).toBeNull()
  })

  it('counts a history opened straight from the address as used', () => {
    const { container } = renderSurface('/?history=1')

    expect(container.querySelector('[data-new-badge="history"]')).toBeNull()
    expect(JSON.parse(localStorage.getItem('newFeatures') ?? '{}').history.used).toBe(true)
  })

  it('opens from any tab, not only the calculator', async () => {
    renderSurface('/cultivars')

    await userEvent.click(screen.getByRole('button', { name: 'Histórico' }))
    expect(await screen.findByText('history sheet')).toBeInTheDocument()
  })
})

// Voltar depois de fechar deve cair na página anterior à sheet, nunca reabri-la.
describe('HistorySurface closing and the history stack', () => {
  function renderHistory(entries: string[]) {
    const router = createMemoryRouter([{ path: '*', element: <HistorySurface /> }], {
      initialEntries: entries,
      initialIndex: entries.length - 1,
    })
    render(<RouterProvider router={router} />)
    return router
  }

  const href = (router: ReturnType<typeof createMemoryRouter>) =>
    router.state.location.pathname + router.state.location.search

  it('pops the entry it pushed on close', async () => {
    const router = renderHistory(['/cultivars', '/'])
    await userEvent.click(screen.getByRole('button', { name: 'Histórico' }))
    await userEvent.click(await screen.findByRole('button', { name: 'dismiss' }))
    await waitFor(() => expect(href(router)).toBe('/'))

    await act(() => router.navigate(-1))
    expect(href(router)).toBe('/cultivars')
  })

  it('replaces a cold-loaded open entry rather than popping past it', async () => {
    const router = renderHistory(['/cultivars', '/?history=1'])
    await userEvent.click(await screen.findByRole('button', { name: 'dismiss' }))
    await waitFor(() => expect(href(router)).toBe('/'))

    await act(() => router.navigate(-1))
    expect(href(router)).toBe('/cultivars')
  })
})
