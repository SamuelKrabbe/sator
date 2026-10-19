import { describe, expect, it, vi } from 'vitest'
import { render, screen, userEvent, within } from '@/test/utils'
import type { UsageBreakdownRow } from '../types/usage'
import { UsageBreakdownTable } from './UsageBreakdownTable'

function row(overrides: Partial<UsageBreakdownRow> = {}): UsageBreakdownRow {
    return {
        key: 'k', label: 'Nome', state: '', active_codes: 3, devices: 5, days_of_use: 100,
        last_seen: '2026-10-15T15:00:00Z',
        compare: { active_codes: 2, devices: 4, days_of_use: 80 },
        ...overrides,
    }
}

function cellsOf(label: string) {
    return within(screen.getByText(label).closest('tr') as HTMLElement)
}

describe('UsageBreakdownTable', () => {
    it('shows the usage columns, the last use and the change in days of use', () => {
        render(<UsageBreakdownTable dimension="brand" rows={[row({ label: 'Alfa' })]} />)
        for (const name of ['Marca', 'Códigos ativos', 'Aparelhos', 'Dias de uso', 'Variação', 'Último uso']) {
            expect(screen.getByRole('columnheader', { name })).toBeInTheDocument()
        }
        expect(cellsOf('Alfa').getByText(/\+25\s?%/)).toBeInTheDocument()
        expect(cellsOf('Alfa').getByText('15/10/2026')).toBeInTheDocument()
    })

    it('drops the active codes column when grouping by code, where it is always one', () => {
        render(<UsageBreakdownTable dimension="code" rows={[row({ label: '1234' })]} />)
        expect(screen.queryByRole('columnheader', { name: 'Códigos ativos' })).not.toBeInTheDocument()
        expect(screen.getByRole('columnheader', { name: 'Código' })).toBeInTheDocument()
    })

    it('shows a dash for the change when the comparison is null', () => {
        render(<UsageBreakdownTable dimension="os" rows={[row({ label: 'Android', compare: null })]} />)
        const change = cellsOf('Android').getByLabelText('Sem comparação disponível para este período')
        expect(change).toHaveTextContent('—')
    })

    it('shows a dash with the six-month hint for null devices', () => {
        render(<UsageBreakdownTable dimension="brand" rows={[row({ label: 'Alfa', devices: null })]} />)
        const cell = cellsOf('Alfa').getByTitle('Aparelhos só são contados nos últimos 6 meses.')
        expect(cell).toHaveTextContent('—')
    })

    it('appends the state to a city and says Desconhecido for an empty label', () => {
        render(<UsageBreakdownTable dimension="city" rows={[row({ label: 'Sorriso', state: 'MT' }), row({ key: 'x', label: '' })]} />)
        expect(screen.getByText('Sorriso/MT')).toBeInTheDocument()
        expect(screen.getByText('Desconhecido')).toBeInTheDocument()
    })

    it('names device types instead of showing the raw API values', () => {
        render(
            <UsageBreakdownTable
                dimension="device_type"
                rows={[row({ key: 'mobile', label: 'mobile' }), row({ key: 'unknown', label: 'unknown' }), row({ key: 'desktop', label: 'desktop' })]}
            />,
        )
        expect(screen.getByText('Celular')).toBeInTheDocument()
        expect(screen.getByText('Computador')).toBeInTheDocument()
        expect(screen.getByText('Desconhecido')).toBeInTheDocument()
        expect(screen.queryByText('mobile')).not.toBeInTheDocument()
    })

    it('calls onRowClick with the key of a clickable row only', async () => {
        const onRowClick = vi.fn()
        const user = userEvent.setup()
        render(
            <UsageBreakdownTable
                dimension="brand"
                onRowClick={onRowClick}
                isRowClickable={(r) => r.key !== 'gone'}
                rows={[row({ key: 'brand-1', label: 'Alfa' }), row({ key: 'gone', label: 'Removida' })]}
            />,
        )
        await user.click(screen.getByRole('button', { name: 'Alfa' }))
        expect(onRowClick).toHaveBeenCalledWith('brand-1')
        expect(screen.queryByRole('button', { name: 'Removida' })).not.toBeInTheDocument()
    })

    it('says so when there are no rows, and scrolls inside its own region', () => {
        render(<UsageBreakdownTable dimension="brand" rows={[]} />)
        expect(screen.getByText('Nenhum uso registrado no período.')).toBeInTheDocument()
        expect(screen.getByRole('region', { name: 'Detalhamento' })).toContainElement(screen.getByRole('table'))
    })
})
