import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { render, screen, userEvent } from '@/test/utils'
import { HistorySurface } from './HistorySurface'

vi.mock('./HistorySheet', () => ({ HistorySheet: () => <div>history sheet</div> }))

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
})
