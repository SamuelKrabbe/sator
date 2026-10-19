import { describe, expect, it } from 'vitest'
import { render, screen, userEvent, within } from '@/test/utils'
import type { Bucket } from '../types/report'
import { ColumnChart } from './ColumnChart'

function bucket(date: string, count: number): Bucket {
    return { date, count, volume_kg: count * 10, value_brl: 0, value_usd: 0, no_area: 0 }
}

const series = [bucket('2026-10-01', 3), bucket('2026-10-02', 0), bucket('2026-10-03', 7)]
const compare = [bucket('2026-09-01', 1), bucket('2026-09-02', 2), bucket('2026-09-03', 4)]

function renderChart(withCompare = true) {
    return render(
        <ColumnChart
            series={series}
            compareSeries={withCompare ? compare : []}
            granularity="day"
            metric="count"
            metricLabel="Negociações"
            formatValue={(v) => `${v} neg.`}
        />,
    )
}

describe('ColumnChart', () => {
    it('renders one focusable column per bucket with the date and value in its label', () => {
        renderChart()
        const columns = screen.getAllByTestId('chart-column')
        expect(columns).toHaveLength(3)
        columns.forEach((c) => expect(c).toHaveAttribute('tabindex', '0'))
        expect(columns[0]).toHaveAttribute('aria-label', expect.stringMatching(/^1 de out\.? de 2026: 3 neg\.$|^1 out\.? 2026: 3 neg\.$/))
        expect(columns[2]).toHaveAttribute('aria-label', expect.stringContaining('7 neg.'))
    })

    it('shows a tooltip with the comparison value when a column takes focus by keyboard', async () => {
        const user = userEvent.setup()
        renderChart()
        expect(screen.queryByTestId('chart-tooltip')).not.toBeInTheDocument()
        await user.tab()
        expect(screen.getAllByTestId('chart-column')[0]).toHaveFocus()
        const tip = await screen.findByTestId('chart-tooltip')
        expect(tip).toHaveTextContent('3 neg.')
        expect(tip).toHaveTextContent('Comparação')
        expect(tip).toHaveTextContent('1 neg.')
    })

    it('offers the same numbers as a table for screen readers', () => {
        renderChart()
        const table = screen.getByRole('table', { name: 'Dados do gráfico' })
        expect(within(table).getAllByRole('row')).toHaveLength(4)
        expect(within(table).getByRole('columnheader', { name: 'Comparação' })).toBeInTheDocument()
    })

    it('omits the comparison column and legend entry without a comparison series', () => {
        renderChart(false)
        expect(screen.queryByRole('columnheader', { name: 'Comparação' })).not.toBeInTheDocument()
    })
})
