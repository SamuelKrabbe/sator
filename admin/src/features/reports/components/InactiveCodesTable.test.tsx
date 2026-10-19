import { describe, expect, it } from 'vitest'
import { render, screen, userEvent, within } from '@/test/utils'
import type { InactiveCode } from '../types/usage'
import { InactiveCodesTable } from './InactiveCodesTable'

function code(n: number, overrides: Partial<InactiveCode> = {}): InactiveCode {
    return {
        id: `id-${n}`, partner_name: `Parceiro ${n}`, brand_name: `Marca ${n}`, code: String(1000 + n),
        last_seen: null, ...overrides,
    }
}

describe('InactiveCodesTable', () => {
    it('lists code, partner, brand and the last use, with Nunca for a code never seen', () => {
        render(<InactiveCodesTable rows={[code(1, { last_seen: '2026-08-03T15:00:00Z' }), code(2)]} />)
        expect(screen.getByRole('heading', { name: 'Sem uso no período' })).toBeInTheDocument()
        for (const name of ['Código', 'Parceiro', 'Marca', 'Último uso']) {
            expect(screen.getByRole('columnheader', { name })).toBeInTheDocument()
        }
        const first = within(screen.getByText('1001').closest('tr') as HTMLElement)
        expect(first.getByText('Parceiro 1')).toBeInTheDocument()
        expect(first.getByText('Marca 1')).toBeInTheDocument()
        expect(first.getByText('03/08/2026')).toBeInTheDocument()
        expect(within(screen.getByText('1002').closest('tr') as HTMLElement).getByText('Nunca')).toBeInTheDocument()
    })

    it('renders each code as plain text, since admin has no record page for a code', () => {
        render(<InactiveCodesTable rows={[code(1)]} />)
        expect(screen.queryByRole('link')).not.toBeInTheDocument()
    })

    it('pages through a long list on the client', async () => {
        const user = userEvent.setup()
        render(<InactiveCodesTable rows={Array.from({ length: 30 }, (_, i) => code(i + 1))} />)
        expect(screen.getByText('1025')).toBeInTheDocument()
        expect(screen.queryByText('1026')).not.toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: /próxima/i }))
        expect(screen.getByText('1026')).toBeInTheDocument()
        expect(screen.queryByText('1001')).not.toBeInTheDocument()
    })

    it('says that everyone used the app when the list is empty', () => {
        render(<InactiveCodesTable rows={[]} />)
        expect(screen.getByText('Todos os códigos ativos usaram o aplicativo no período.')).toBeInTheDocument()
        expect(screen.queryByRole('table')).not.toBeInTheDocument()
    })
})
