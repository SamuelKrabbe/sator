import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, userEvent } from '@/test/utils'
import type { Totals } from '../types/report'
import { Scorecards } from './Scorecards'

function totals(overrides: Partial<Totals> = {}): Totals {
    return { count: 10, volume_kg: 500, value_brl: 2000, value_usd: 0, no_area: 1, clients: 4, ...overrides }
}

describe('Scorecards', () => {
    it('hides the clients card when the API sent null, and the US$ card while it is empty', () => {
        render(<Scorecards totals={totals({ clients: null })} compareTotals={totals({ clients: null })} metric="count" onMetricChange={vi.fn()} />)
        expect(screen.queryByText('Clientes')).not.toBeInTheDocument()
        expect(screen.queryByText('Valor negociado (US$)')).not.toBeInTheDocument()
        expect(screen.getByText('Valor negociado (R$)')).toBeInTheDocument()
    })

    it('shows clients and the US$ card when there is data for them', () => {
        render(<Scorecards totals={totals({ value_usd: 300 })} compareTotals={totals()} metric="count" onMetricChange={vi.fn()} />)
        expect(screen.getByText('Clientes')).toBeInTheDocument()
        expect(screen.getByText('Valor negociado (US$)')).toBeInTheDocument()
    })

    it('marks the active metric and reports a click on another card', async () => {
        const onMetricChange = vi.fn()
        const user = userEvent.setup()
        render(<Scorecards totals={totals()} compareTotals={totals()} metric="count" onMetricChange={onMetricChange} />)
        expect(screen.getByRole('button', { name: /^Negociações/ })).toHaveAttribute('aria-pressed', 'true')
        await user.click(screen.getByRole('button', { name: /^Volume negociado/ }))
        expect(onMetricChange).toHaveBeenCalledWith('volume_kg')
    })

    describe('long values', () => {
        afterEach(() => vi.restoreAllMocks())

        // O jsdom não tem layout: o card informa as larguras de um celular de 360px, a do texto natural e a da caixa.
        function fakeLayout(natural: number, box: number) {
            vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(natural)
            vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(box)
        }

        it('shows the full value while it fits', () => {
            fakeLayout(100, 124)
            render(<Scorecards totals={totals({ value_brl: 1234567.89 })} compareTotals={totals()} metric="count" onMetricChange={vi.fn()} />)
            expect(screen.getByText(/^R\$\s1\.234\.567,89$/)).toBeVisible()
        })

        it('compacts a value wider than its card and keeps the full one for readers', () => {
            fakeLayout(175, 124)
            render(<Scorecards totals={totals({ value_brl: 1234567.89 })} compareTotals={totals()} metric="count" onMetricChange={vi.fn()} />)
            expect(screen.getByText(/^R\$\s1,2\smi$/)).toBeInTheDocument()
            const card = screen.getByRole('button', { name: /^Valor negociado \(R\$\)/ })
            expect(card).toHaveTextContent(/R\$\s1\.234\.567,89/)
            expect(card.querySelector('[title]')).toHaveAttribute('title', expect.stringMatching(/R\$\s1\.234\.567,89/))
        })
    })
})
