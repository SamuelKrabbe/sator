import { describe, expect, it } from 'vitest'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { render, screen, userEvent } from '@/test/utils'
import { useReportParams } from './reportParams'

function Probe() {
    const p = useReportParams()
    const location = useLocation()
    return (
        <div>
            <output data-testid="search">{location.search}</output>
            <output data-testid="state">
                {JSON.stringify({ preset: p.preset, compareWith: p.compareWith, dimension: p.dimension, metric: p.metric, page: p.page, filters: p.filters })}
            </output>
            <output data-testid="range">{`${p.range.from}|${p.range.to}|${p.range.compareFrom}|${p.range.compareTo}`}</output>
            <button onClick={() => p.setPreset('lastMonth')}>last month</button>
            <button onClick={() => p.setCompareWith('yearAgo')}>year ago</button>
            <button onClick={() => p.setFilter('state', 'PR')}>state PR</button>
            <button onClick={() => p.setFilter('state', '')}>clear state</button>
            <button onClick={() => p.setDimension('cultivar')}>cultivar</button>
            <button onClick={() => p.setMetric('volume_kg')}>kg</button>
            <button onClick={() => p.setPage(3)}>page 3</button>
            <button onClick={() => p.setCustom({ from: '2026-01-10', to: '2026-02-20' })}>custom</button>
        </div>
    )
}

function renderAt(search: string) {
    return render(
        <MemoryRouter initialEntries={[`/reports/negotiations${search}`]}>
            <Probe />
        </MemoryRouter>,
    )
}

const state = () => JSON.parse(screen.getByTestId('state').textContent ?? '{}')
const search = () => new URLSearchParams(screen.getByTestId('search').textContent ?? '')

describe('useReportParams', () => {
    it('reads every control back from the URL, compare mode included', () => {
        renderAt('?range=lastMonth&compare=yearAgo&dim=cultivar&sort=value_brl&page=2&state=PR&brand=b-1')
        expect(state()).toMatchObject({
            preset: 'lastMonth', compareWith: 'yearAgo', dimension: 'cultivar', metric: 'value_brl', page: 2,
            filters: { state: 'PR', brandId: 'b-1', partnerId: '', client: '' },
        })
    })

    it('falls back to the defaults on values it does not know', () => {
        renderAt('?range=forever&compare=never&dim=venda&sort=price&page=-4')
        expect(state()).toMatchObject({ preset: 'thisMonth', compareWith: 'previous', dimension: 'partner', metric: 'count', page: 1 })
    })

    it('writes changes to the URL and keeps defaults out of it', async () => {
        const user = userEvent.setup()
        renderAt('')
        expect(screen.getByTestId('search').textContent).toBe('')

        await user.click(screen.getByText('last month'))
        await user.click(screen.getByText('year ago'))
        expect(search().get('range')).toBe('lastMonth')
        expect(search().get('compare')).toBe('yearAgo')
        expect(state()).toMatchObject({ preset: 'lastMonth', compareWith: 'yearAgo' })

        await user.click(screen.getByText('state PR'))
        expect(search().get('state')).toBe('PR')
        await user.click(screen.getByText('clear state'))
        expect(search().has('state')).toBe(false)
    })

    it('returns to page one when anything but the page changes', async () => {
        const user = userEvent.setup()
        renderAt('')
        await user.click(screen.getByText('page 3'))
        expect(state().page).toBe(3)
        await user.click(screen.getByText('state PR'))
        expect(state().page).toBe(1)

        await user.click(screen.getByText('page 3'))
        await user.click(screen.getByText('cultivar'))
        expect(state()).toMatchObject({ page: 1, dimension: 'cultivar' })

        await user.click(screen.getByText('page 3'))
        await user.click(screen.getByText('kg'))
        expect(state()).toMatchObject({ page: 1, metric: 'volume_kg' })
    })

    it('holds a custom range in the URL and resolves it with its comparison', async () => {
        const user = userEvent.setup()
        renderAt('')
        await user.click(screen.getByText('custom'))
        expect(search().get('from')).toBe('2026-01-10')
        expect(screen.getByTestId('range').textContent).toBe('2026-01-10|2026-02-20|2025-11-29|2026-01-09')
    })
})
