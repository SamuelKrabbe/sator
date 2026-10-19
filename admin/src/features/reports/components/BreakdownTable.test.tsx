import { describe, expect, it, vi } from 'vitest'
import { render, screen, userEvent, within } from '@/test/utils'
import type { BreakdownRow } from '../types/report'
import { BreakdownTable } from './BreakdownTable'

function row(overrides: Partial<BreakdownRow> = {}): BreakdownRow {
    return {
        key: 'k', label: 'Nome', state: '', count: 100, volume_kg: 1200, value_brl: 5000, value_usd: 0, no_area: 2,
        last_at: '2026-10-15T15:00:00Z',
        compare: { count: 80, volume_kg: 1000, value_brl: 4000, value_usd: 0 },
        ...overrides,
    }
}

function cellsOf(label: string) {
    return within(screen.getByText(label).closest('tr') as HTMLElement)
}

describe('BreakdownTable', () => {
    it('shows +25% for 100 against 80, novo for 5 against 0 and a dash for 0 against 0', () => {
        render(
            <BreakdownTable
                metric="count"
                dimension="brand"
                showUsd={false}
                rows={[
                    row({ key: 'a', label: 'Alfa' }),
                    row({ key: 'b', label: 'Beta', count: 5, compare: { count: 0, volume_kg: 0, value_brl: 0, value_usd: 0 } }),
                    row({ key: 'c', label: 'Gama', count: 0, compare: { count: 0, volume_kg: 0, value_brl: 0, value_usd: 0 } }),
                ]}
            />,
        )
        expect(cellsOf('Alfa').getByText(/\+25\s?%/)).toBeInTheDocument()
        expect(cellsOf('Beta').getByText('novo')).toBeInTheDocument()
        expect(cellsOf('Gama').getByText('—')).toBeInTheDocument()
    })

    it('shows the last negotiation on every row and the US$ column only when asked', () => {
        const { rerender } = render(
            <BreakdownTable metric="count" dimension="brand" showUsd={false} rows={[row({ label: 'Alfa' }), row({ key: 'z', label: 'Beta' })]} />,
        )
        expect(screen.getByRole('columnheader', { name: 'Última negociação' })).toBeInTheDocument()
        expect(screen.getAllByText('15/10/2026')).toHaveLength(2)
        expect(screen.queryByRole('columnheader', { name: 'Valor (US$)' })).not.toBeInTheDocument()
        rerender(<BreakdownTable metric="count" dimension="brand" showUsd rows={[row()]} />)
        expect(screen.getByRole('columnheader', { name: 'Valor (US$)' })).toBeInTheDocument()
    })

    it('calls onRowClick with the row key, and leaves a non-clickable row as plain text', async () => {
        const onRowClick = vi.fn()
        const user = userEvent.setup()
        render(
            <BreakdownTable
                metric="count"
                dimension="brand"
                showUsd={false}
                onRowClick={onRowClick}
                isRowClickable={(r) => r.key !== 'gone'}
                rows={[row({ key: 'brand-1', label: 'Alfa' }), row({ key: 'gone', label: 'Removida' })]}
            />,
        )
        await user.click(screen.getByRole('button', { name: 'Alfa' }))
        expect(onRowClick).toHaveBeenCalledWith('brand-1')
        expect(screen.queryByRole('button', { name: 'Removida' })).not.toBeInTheDocument()
        expect(screen.getByText('Removida')).toBeInTheDocument()
    })

    it('appends the state to a city', () => {
        render(<BreakdownTable metric="count" dimension="city" showUsd={false} rows={[row({ label: 'Sorriso', state: 'MT' })]} />)
        expect(screen.getByText('Sorriso/MT')).toBeInTheDocument()
    })

    it('scrolls inside its own container', () => {
        render(<BreakdownTable metric="count" dimension="brand" showUsd={false} rows={[row()]} />)
        const region = screen.getByRole('region', { name: 'Detalhamento' })
        expect(region).toContainElement(screen.getByRole('table'))
    })
})
