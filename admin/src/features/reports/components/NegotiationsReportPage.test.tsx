import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { PageHeaderProvider, PAGE_ACTIONS_SLOT_ID } from '@/components/layout/PageHeaderContext'
import { AuthContext } from '@/features/auth'
import { EventsContext } from '@/features/events'
import type { SSEEvent } from '@/features/events'
import { render, screen, userEvent, waitFor, within } from '@/test/utils'
import type { BreakdownResponse, ListResponse, SummaryResponse } from '../types/report'
import { resolveRange, saoPauloToday } from '../utils/dateRange'
import { NegotiationsReportPage } from './NegotiationsReportPage'

const BRAND_ID = '3f2b8c1e-5a4d-4e6f-9a1b-0c2d3e4f5a6b'

const api = vi.hoisted(() => ({
    getNegotiationSummary: vi.fn(),
    getNegotiationBreakdown: vi.fn(),
    getNegotiationList: vi.fn(),
    exportNegotiationsCsv: vi.fn(),
    anonymizeNegotiationsOfClient: vi.fn(),
}))
vi.mock('@/features/reports/api/negotiationReports', () => api)
vi.mock('../api/negotiationReports', () => api)
vi.mock('@/features/partners', () => ({
    usePartners: () => ({ partners: [], allBrands: [{ id: BRAND_ID, name: 'Alfa' }] }),
}))

const zero = { count: 0, volume_kg: 0, value_brl: 0, value_usd: 0, no_area: 0 }

function summary(overrides: Partial<SummaryResponse> = {}): SummaryResponse {
    return {
        totals: { count: 12, volume_kg: 3400, value_brl: 91000, value_usd: 0, no_area: 1, clients: 5 },
        compare_totals: { count: 8, volume_kg: 3000, value_brl: 80000, value_usd: 0, no_area: 0, clients: 4 },
        series: [
            { ...zero, date: '2026-10-01', count: 5, volume_kg: 100 },
            { ...zero, date: '2026-10-02', count: 7, volume_kg: 200 },
        ],
        compare_series: [{ ...zero, date: '2026-09-01', count: 4 }],
        granularity: 'day',
        ...overrides,
    }
}

const breakdown: BreakdownResponse = {
    total_rows: 1,
    rows: [{
        key: BRAND_ID, label: 'Alfa', state: '', count: 12, volume_kg: 3400, value_brl: 91000, value_usd: 0, no_area: 1,
        last_at: '2026-10-15T15:00:00Z', compare: { count: 8, volume_kg: 3000, value_brl: 80000, value_usd: 0 },
    }],
}

const list: ListResponse = {
    total_rows: 3,
    rows: [{
        id: 'n1', delivered_at: '2026-10-15T15:00:00Z', client_name: 'Ana Souza', farm_name: 'Boa Vista', kind: 'calculation',
        format: 'pdf', delivery: 'shared', cultivar_names: ['BRS Piatã'], partner_name: 'Basso', brand_name: 'Alfa', code: '1234',
        city: 'Sorriso', state: 'MT', volume_kg: 500, value: 1500, currency: 'BRL', sends: 1, last_delivered_at: '2026-10-15T15:00:00Z',
    }],
}

function setWide() {
    window.matchMedia = ((query: string) => ({
        matches: true, media: query, onchange: null, addListener: () => { }, removeListener: () => { },
        addEventListener: () => { }, removeEventListener: () => { }, dispatchEvent: () => false,
    })) as typeof window.matchMedia
}

function renderPage({ superuser = false, url = '/reports/negotiations', event = null as SSEEvent | null } = {}) {
    const tree = (lastEvent: SSEEvent | null) => (
        <MemoryRouter initialEntries={[url]}>
            <AuthContext.Provider value={{ user: null, userIsSuperuser: superuser, isAuthenticated: true, isLoading: false, handleLogout: () => { }, setUser: () => { }, refetchUser: () => { } }}>
                <EventsContext.Provider value={{ lastEvent, error: null }}>
                    <PageHeaderProvider>
                        <div id={PAGE_ACTIONS_SLOT_ID} />
                        <NegotiationsReportPage />
                    </PageHeaderProvider>
                </EventsContext.Provider>
            </AuthContext.Provider>
        </MemoryRouter>
    )
    const utils = render(tree(event))
    return { ...utils, emit: (e: SSEEvent) => utils.rerender(tree(e)) }
}

async function pickOption(user: ReturnType<typeof userEvent.setup>, comboboxName: string, option: string) {
    await user.click(screen.getByRole('combobox', { name: comboboxName }))
    await user.click(await screen.findByRole('option', { name: option }))
}

describe('NegotiationsReportPage', () => {
    const originalMatchMedia = window.matchMedia

    beforeEach(() => {
        setWide()
        Object.values(api).forEach((m) => m.mockReset())
        api.getNegotiationSummary.mockResolvedValue(summary())
        api.getNegotiationBreakdown.mockResolvedValue(breakdown)
        api.getNegotiationList.mockResolvedValue(list)
        URL.createObjectURL = vi.fn(() => 'blob:csv')
        URL.revokeObjectURL = vi.fn()
    })
    afterEach(() => { window.matchMedia = originalMatchMedia })

    it('always shows the supporting text and never calls a negotiation a sale', async () => {
        renderPage({ superuser: true })
        const note = await screen.findByText(/Não é uma venda concluída/)
        expect(note).toBeVisible()
        await screen.findByText('Detalhamento')
        // The disclaimer is the one place the word may appear.
        const rest = (document.body.textContent ?? '').replace(note.textContent ?? '', '')
        expect(rest).not.toMatch(/vend[ao]|vendido/i)
    })

    it('hides clients, the client dimension, the list and the export from a non-superuser', async () => {
        const user = userEvent.setup()
        renderPage({ superuser: false })
        await screen.findByText('Detalhamento')
        expect(screen.queryByText('Clientes')).not.toBeInTheDocument()
        expect(screen.queryByText('Negociações no período')).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Exportar CSV/ })).not.toBeInTheDocument()
        expect(api.getNegotiationList).not.toHaveBeenCalled()
        await user.click(screen.getByRole('combobox', { name: 'Agrupar por' }))
        expect(await screen.findByRole('option', { name: 'Parceiro' })).toBeInTheDocument()
        expect(screen.queryByRole('option', { name: 'Cliente' })).not.toBeInTheDocument()
    })

    it('shows everything to a superuser', async () => {
        renderPage({ superuser: true })
        expect(await screen.findByText('Clientes')).toBeInTheDocument()
        expect(await screen.findByText('Negociações no período')).toBeInTheDocument()
        expect(screen.getByText('Ana Souza')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /Exportar CSV/ })).toBeInTheDocument()
    })

    it('labels each list row with its format and falls back to the unnamed client for a summary', async () => {
        api.getNegotiationList.mockResolvedValue({
            total_rows: 2,
            rows: [
                ...list.rows,
                { ...list.rows[0], id: 'n2', client_name: '', farm_name: '', format: 'summary', delivery: 'copied', kind: 'comparison' },
            ],
        })
        renderPage({ superuser: true })
        const pdfRow = (await screen.findByRole('link', { name: 'Abrir negociação de Ana Souza' })).closest('tr') as HTMLElement
        expect(within(pdfRow).getByText('PDF · Cálculo')).toBeInTheDocument()
        const summaryRow = screen.getByRole('link', { name: 'Abrir negociação de Sem nome' }).closest('tr') as HTMLElement
        expect(within(summaryRow).getByText('Resumo · Comparação')).toBeInTheDocument()
    })

    it('shows the send count on a row only when the quote was sent more than once', async () => {
        api.getNegotiationList.mockResolvedValue({
            total_rows: 2,
            rows: [
                ...list.rows,
                { ...list.rows[0], id: 'n2', client_name: 'Beto Lima', sends: 3, last_delivered_at: '2026-10-18T15:00:00Z' },
            ],
        })
        renderPage({ superuser: true })
        const single = (await screen.findByRole('link', { name: 'Abrir negociação de Ana Souza' })).closest('tr') as HTMLElement
        expect(within(single).getByText('PDF · Cálculo')).toBeInTheDocument()
        expect(within(single).queryByText(/envio/)).not.toBeInTheDocument()
        const repeated = screen.getByRole('link', { name: 'Abrir negociação de Beto Lima' }).closest('tr') as HTMLElement
        expect(within(repeated).getByText('PDF · Cálculo · 3 envios')).toBeInTheDocument()
    })

    it('switches the chart metric when a scorecard is clicked and sorts the breakdown by it', async () => {
        const user = userEvent.setup()
        renderPage()
        const group = await screen.findByRole('group', { name: /Gráfico de colunas: Negociações/ })
        expect(group).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: /^Volume negociado/ }))
        expect(await screen.findByRole('group', { name: /Gráfico de colunas: Volume negociado/ })).toBeInTheDocument()
        await waitFor(() => expect(api.getNegotiationBreakdown).toHaveBeenLastCalledWith(expect.anything(), 'partner', 'volume_kg', 1))
    })

    it('shows the last negotiation and the change against the comparison on every row', async () => {
        renderPage({ url: '/reports/negotiations?dim=brand' })
        const row = (await screen.findByRole('button', { name: 'Alfa' })).closest('tr') as HTMLElement
        expect(within(row).getByText('15/10/2026')).toBeInTheDocument()
        expect(within(row).getByText(/\+50\s?%/)).toBeInTheDocument()
        expect(screen.getByRole('columnheader', { name: 'Última negociação' })).toBeInTheDocument()
    })

    it('adds a filter chip when a breakdown row is clicked, and refetches with it', async () => {
        const user = userEvent.setup()
        renderPage({ url: '/reports/negotiations?dim=brand' })
        await user.click(await screen.findByRole('button', { name: 'Alfa' }))
        expect(await screen.findByText('Marca: Alfa')).toBeInTheDocument()
        await waitFor(() => {
            const last = api.getNegotiationSummary.mock.calls.at(-1)?.[0]
            expect(last.filters.brandId).toBe(BRAND_ID)
        })
    })

    it('refetches against the same period a year ago when the comparison changes', async () => {
        const user = userEvent.setup()
        renderPage()
        await screen.findByText('Detalhamento')
        await pickOption(user, 'Comparar com', 'Mesmo período do ano passado')
        const expected = resolveRange('thisMonth', saoPauloToday(), undefined, 'yearAgo')
        await waitFor(() => {
            const last = api.getNegotiationSummary.mock.calls.at(-1)?.[0]
            expect(last.compareFrom).toBe(expected.compareFrom)
            expect(last.compareTo).toBe(expected.compareTo)
        })
    })

    it('shows an empty state when the period has no negotiations', async () => {
        api.getNegotiationSummary.mockResolvedValue(summary({ totals: { count: 0, volume_kg: 0, value_brl: 0, value_usd: 0, no_area: 0, clients: 0 } }))
        renderPage()
        expect(await screen.findByText('Nenhuma negociação no período')).toBeInTheDocument()
    })

    it('shows a load error with a retry', async () => {
        api.getNegotiationSummary.mockRejectedValueOnce(new Error('boom'))
        const user = userEvent.setup()
        renderPage()
        expect(await screen.findByText('Não foi possível carregar o relatório.')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: /tentar/i }))
        expect(await screen.findByText('Detalhamento')).toBeInTheDocument()
    })

    it('refetches when a negotiations event arrives', async () => {
        const { emit } = renderPage()
        await screen.findByText('Detalhamento')
        const before = api.getNegotiationSummary.mock.calls.length
        emit({ id: 1, entity: 'negotiations', action: 'created', timestamp: '' } as unknown as SSEEvent)
        await waitFor(() => expect(api.getNegotiationSummary.mock.calls.length).toBeGreaterThan(before))
    })

    it('exports the current query as CSV', async () => {
        api.exportNegotiationsCsv.mockResolvedValue({ blob: new Blob(['a']), filename: 'negociacoes.csv' })
        const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => { })
        const user = userEvent.setup()
        renderPage({ superuser: true })
        await user.click(await screen.findByRole('button', { name: /Exportar CSV/ }))
        await waitFor(() => expect(api.exportNegotiationsCsv).toHaveBeenCalled())
        await waitFor(() => expect(click).toHaveBeenCalled())
        expect(URL.createObjectURL).toHaveBeenCalled()
        click.mockRestore()
    })

    it('anonymises every negotiation of the filtered client after a confirmation that names the count', async () => {
        api.anonymizeNegotiationsOfClient.mockResolvedValue({ count: 3 })
        const user = userEvent.setup()
        renderPage({ superuser: true, url: '/reports/negotiations?client=Ana%20Souza' })
        await user.click(await screen.findByRole('button', { name: 'Anonimizar todas deste cliente' }))
        const dialog = await screen.findByRole('dialog')
        expect(dialog).toHaveTextContent('Anonimizar as negociações de “Ana Souza”?')
        expect(dialog).toHaveTextContent('No período selecionado: 3')
        expect(api.anonymizeNegotiationsOfClient).not.toHaveBeenCalled()
        await user.click(within(dialog).getByRole('button', { name: 'Anonimizar todas' }))
        await waitFor(() => expect(api.anonymizeNegotiationsOfClient).toHaveBeenCalledWith('Ana Souza'))
        await waitFor(() => expect(screen.queryByText('Cliente: Ana Souza')).not.toBeInTheDocument())
    })
})
