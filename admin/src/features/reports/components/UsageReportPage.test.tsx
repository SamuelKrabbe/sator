import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { PageHeaderProvider, PAGE_ACTIONS_SLOT_ID } from '@/components/layout/PageHeaderContext'
import { ApiError } from '@/lib/api'
import { render, screen, userEvent, waitFor, within } from '@/test/utils'
import type { InactiveResponse, UsageBreakdownResponse, UsageSummaryResponse } from '../types/usage'
import { UsageReportPage } from './UsageReportPage'

const BRAND_ID = '3f2b8c1e-5a4d-4e6f-9a1b-0c2d3e4f5a6b'

const api = vi.hoisted(() => ({
    getUsageSummary: vi.fn(),
    getUsageBreakdown: vi.fn(),
    getInactiveCodes: vi.fn(),
}))
vi.mock('../api/usageReports', () => api)
vi.mock('@/features/partners', () => ({
    usePartners: () => ({ partners: [], allBrands: [{ id: BRAND_ID, name: 'Alfa' }] }),
}))

function summary(overrides: Partial<UsageSummaryResponse> = {}): UsageSummaryResponse {
    return {
        totals: { active_codes: 12, active_devices: 15, days_of_use: 140, pdfs_sent: 9, summaries_sent: 4 },
        compare_totals: { active_codes: 10, active_devices: 14, days_of_use: 100, pdfs_sent: 6, summaries_sent: 2 },
        series: [
            { date: '2026-10-01', active_codes: 5, active_devices: 6, days_of_use: 5 },
            { date: '2026-10-02', active_codes: 7, active_devices: 8, days_of_use: 7 },
        ],
        compare_series: [{ date: '2026-09-01', active_codes: 4, active_devices: 4, days_of_use: 4 }],
        granularity: 'day',
        rollup: false,
        compare_rollup: false,
        ...overrides,
    }
}

const breakdown: UsageBreakdownResponse = {
    total_rows: 1,
    rows: [{
        key: '1234', label: '1234', state: '', active_codes: 1, devices: 2, days_of_use: 20,
        last_seen: '2026-10-15T15:00:00Z', compare: { active_codes: 1, devices: 2, days_of_use: 10 },
    }],
}

const inactive: InactiveResponse = {
    rows: [{ id: 'pb1', partner_name: 'Basso', brand_name: 'Alfa', code: '4321', last_seen: null }],
}

function setWide() {
    window.matchMedia = ((query: string) => ({
        matches: true, media: query, onchange: null, addListener: () => { }, removeListener: () => { },
        addEventListener: () => { }, removeEventListener: () => { }, dispatchEvent: () => false,
    })) as typeof window.matchMedia
}

function renderPage(url = '/reports/usage') {
    return render(
        <MemoryRouter initialEntries={[url]}>
            <PageHeaderProvider>
                <div id={PAGE_ACTIONS_SLOT_ID} />
                <UsageReportPage />
            </PageHeaderProvider>
        </MemoryRouter>,
    )
}

async function pickOption(user: ReturnType<typeof userEvent.setup>, comboboxName: string, option: string) {
    await user.click(screen.getByRole('combobox', { name: comboboxName }))
    await user.click(await screen.findByRole('option', { name: option }))
}

describe('UsageReportPage', () => {
    const originalMatchMedia = window.matchMedia

    beforeEach(() => {
        setWide()
        Object.values(api).forEach((m) => m.mockReset())
        api.getUsageSummary.mockResolvedValue(summary())
        api.getUsageBreakdown.mockResolvedValue(breakdown)
        api.getInactiveCodes.mockResolvedValue(inactive)
    })
    afterEach(() => { window.matchMedia = originalMatchMedia })

    it('shows the five scorecards with their values', async () => {
        renderPage()
        const group = await screen.findByRole('group', { name: 'Totais do período' })
        expect(within(group).getByText('Códigos ativos').parentElement).toHaveTextContent('12')
        expect(within(group).getByText('Aparelhos ativos').parentElement).toHaveTextContent('15')
        expect(within(group).getByText('Dias de uso').parentElement).toHaveTextContent('140')
        expect(within(group).getByText('PDFs enviados').parentElement).toHaveTextContent('9')
        expect(within(group).getByText('Resumos enviados').parentElement).toHaveTextContent('4')
    })

    it('links the summaries scorecard to the negotiations report for the same period', async () => {
        renderPage('/reports/usage?range=lastMonth&compare=yearAgo&state=MT')
        const link = await screen.findByRole('link', { name: /Resumos enviados/ })
        const href = new URL(link.getAttribute('href') ?? '', 'http://x')
        expect(href.pathname).toBe('/reports/negotiations')
        expect(Object.fromEntries(href.searchParams)).toEqual({ range: 'lastMonth', compare: 'yearAgo', state: 'MT' })
    })

    it('shows a dash with the six-month hint for null devices', async () => {
        api.getUsageSummary.mockResolvedValue(summary({
            totals: { active_codes: 12, active_devices: null, days_of_use: 140, pdfs_sent: 9, summaries_sent: 4 },
            compare_totals: { active_codes: 10, active_devices: null, days_of_use: 100, pdfs_sent: 6, summaries_sent: 2 },
        }))
        renderPage()
        const group = await screen.findByRole('group', { name: 'Totais do período' })
        const hint = within(group).getByTitle('Aparelhos só são contados nos últimos 6 meses.')
        expect(hint).toHaveTextContent('—')
    })

    it('links the PDFs scorecard to the negotiations report for the same period and filters', async () => {
        renderPage(`/reports/usage?range=lastMonth&compare=yearAgo&brand=${BRAND_ID}&state=MT&dim=city&page=2`)
        const link = await screen.findByRole('link', { name: /PDFs enviados/ })
        const href = new URL(link.getAttribute('href') ?? '', 'http://x')
        expect(href.pathname).toBe('/reports/negotiations')
        expect(Object.fromEntries(href.searchParams)).toEqual({
            range: 'lastMonth', compare: 'yearAgo', brand: BRAND_ID, state: 'MT',
        })
    })

    it('links a custom range with its dates', async () => {
        renderPage('/reports/usage?range=custom&from=2026-09-01&to=2026-09-20')
        const link = await screen.findByRole('link', { name: /PDFs enviados/ })
        const href = new URL(link.getAttribute('href') ?? '', 'http://x')
        expect(Object.fromEntries(href.searchParams)).toEqual({ range: 'custom', from: '2026-09-01', to: '2026-09-20' })
    })

    it('draws days of use by default and switches the chart when a scorecard is clicked', async () => {
        const user = userEvent.setup()
        renderPage()
        expect(await screen.findByRole('group', { name: /Dias de uso por dia/ })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /^Dias de uso/ })).toHaveAttribute('aria-pressed', 'true')
        await user.click(screen.getByRole('button', { name: /^Códigos ativos/ }))
        expect(screen.getByRole('group', { name: /Códigos ativos por dia/ })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /^Códigos ativos/ })).toHaveAttribute('aria-pressed', 'true')
        await user.click(screen.getByRole('button', { name: /^Aparelhos ativos/ }))
        expect(screen.getByRole('group', { name: /Aparelhos ativos por dia/ })).toBeInTheDocument()
        expect(screen.getAllByTestId('chart-column').map((c) => c.getAttribute('aria-label'))).toEqual([
            expect.stringMatching(/: 6$/), expect.stringMatching(/: 8$/),
        ])
    })

    it('reads the metric from the sort param', async () => {
        renderPage('/reports/usage?sort=active_codes')
        expect(await screen.findByRole('group', { name: /Códigos ativos por dia/ })).toBeInTheDocument()
    })

    it('does not make the devices card selectable when devices are null, and falls back to days of use', async () => {
        api.getUsageSummary.mockResolvedValue(summary({
            totals: { active_codes: 12, active_devices: null, days_of_use: 140, pdfs_sent: 9, summaries_sent: 4 },
            compare_totals: { active_codes: 10, active_devices: null, days_of_use: 100, pdfs_sent: 6, summaries_sent: 2 },
            series: [
                { date: '2026-10-01', active_codes: 5, active_devices: null, days_of_use: 5 },
                { date: '2026-10-02', active_codes: 7, active_devices: null, days_of_use: 7 },
            ],
            compare_series: [{ date: '2026-09-01', active_codes: 4, active_devices: null, days_of_use: 4 }],
        }))
        renderPage('/reports/usage?sort=active_devices')
        expect(await screen.findByRole('group', { name: /Dias de uso por dia/ })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /^Aparelhos ativos/ })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: /^Dias de uso/ })).toHaveAttribute('aria-pressed', 'true')
    })

    it('keeps the PDFs scorecard a link, not a metric', async () => {
        renderPage()
        await screen.findByRole('link', { name: /PDFs enviados/ })
        expect(screen.queryByRole('button', { name: /^PDFs enviados/ })).not.toBeInTheDocument()
    })

    it('notes that the range was read in whole months only when the API says rollup', async () => {
        const { unmount } = renderPage()
        await screen.findByText('Detalhamento')
        expect(screen.queryByText(/contado em meses inteiros/)).not.toBeInTheDocument()
        unmount()
        api.getUsageSummary.mockResolvedValue(summary({ rollup: true, granularity: 'month' }))
        renderPage()
        expect(await screen.findByText(/contado em meses inteiros/)).toBeVisible()
    })

    it('draws the primary series alone when compare_series is empty', async () => {
        api.getUsageSummary.mockResolvedValue(summary({ compare_series: [] }))
        renderPage()
        expect(await screen.findAllByTestId('chart-column')).toHaveLength(2)
        expect(screen.queryByText('Período de comparação')).not.toBeInTheDocument()
    })

    it('draws the comparison line when there is one', async () => {
        renderPage()
        await screen.findAllByTestId('chart-column')
        expect(screen.getByText('Período de comparação')).toBeInTheDocument()
    })

    it('groups by code first, then refetches when the dimension changes', async () => {
        const user = userEvent.setup()
        renderPage()
        await screen.findByText('Detalhamento')
        await waitFor(() => expect(api.getUsageBreakdown).toHaveBeenLastCalledWith(expect.anything(), 'code', 1))
        expect(screen.queryByRole('columnheader', { name: 'Códigos ativos' })).not.toBeInTheDocument()
        await pickOption(user, 'Agrupar por', 'Cidade/UF')
        await waitFor(() => expect(api.getUsageBreakdown).toHaveBeenLastCalledWith(expect.anything(), 'city', 1))
        expect(await screen.findByRole('columnheader', { name: 'Códigos ativos' })).toBeInTheDocument()
    })

    it('offers every usage dimension', async () => {
        const user = userEvent.setup()
        renderPage()
        await screen.findByText('Detalhamento')
        await user.click(screen.getByRole('combobox', { name: 'Agrupar por' }))
        for (const name of ['Cidade/UF', 'UF', 'Marca', 'Parceiro', 'Código', 'Tipo de aparelho', 'Sistema']) {
            expect(await screen.findByRole('option', { name })).toBeInTheDocument()
        }
    })

    it('disables the device type and system dimensions when the range reaches past six months', async () => {
        api.getUsageSummary.mockResolvedValue(summary({ rollup: true, granularity: 'month' }))
        const user = userEvent.setup()
        renderPage()
        await screen.findByText(/contado em meses inteiros/)
        await user.click(screen.getByRole('combobox', { name: 'Agrupar por' }))
        expect(await screen.findByRole('option', { name: 'Tipo de aparelho' })).toHaveAttribute('aria-disabled', 'true')
        expect(screen.getByRole('option', { name: 'Sistema' })).toHaveAttribute('aria-disabled', 'true')
        expect(screen.getByRole('option', { name: 'Cidade/UF' })).not.toHaveAttribute('aria-disabled', 'true')
    })

    it('falls back to code instead of asking for a raw-only dimension the range cannot answer', async () => {
        api.getUsageSummary.mockResolvedValue(summary({ rollup: true, granularity: 'month' }))
        renderPage('/reports/usage?dim=os')
        await screen.findByText(/contado em meses inteiros/)
        await waitFor(() => expect(api.getUsageBreakdown).toHaveBeenLastCalledWith(expect.anything(), 'code', 1))
        expect(api.getUsageBreakdown).not.toHaveBeenCalledWith(expect.anything(), 'os', expect.anything())
    })

    it('does not ask for a raw-only dimension before the summary says whether it is allowed', async () => {
        let resolve: (v: UsageSummaryResponse) => void = () => { }
        api.getUsageSummary.mockReturnValue(new Promise((r) => { resolve = r }))
        renderPage('/reports/usage?dim=device_type')
        await new Promise((r) => setTimeout(r, 20))
        expect(api.getUsageBreakdown).not.toHaveBeenCalled()
        resolve(summary())
        await waitFor(() => expect(api.getUsageBreakdown).toHaveBeenCalledWith(expect.anything(), 'device_type', 1))
    })

    it('does not ask for a raw-only dimension on a new range while the last range\'s summary is shown', async () => {
        const user = userEvent.setup()
        renderPage('/reports/usage?dim=os')
        await waitFor(() => expect(api.getUsageBreakdown).toHaveBeenCalledWith(expect.anything(), 'os', 1))
        api.getUsageBreakdown.mockClear()
        let resolve: (v: UsageSummaryResponse) => void = () => { }
        api.getUsageSummary.mockReturnValue(new Promise((r) => { resolve = r }))
        await pickOption(user, 'Período', 'Últimos 12 meses')
        await new Promise((r) => setTimeout(r, 20))
        expect(api.getUsageBreakdown).not.toHaveBeenCalledWith(expect.anything(), 'os', expect.anything())
        resolve(summary({ rollup: true, granularity: 'month' }))
        await waitFor(() => expect(api.getUsageBreakdown).toHaveBeenCalledWith(expect.anything(), 'code', 1))
        expect(api.getUsageBreakdown).not.toHaveBeenCalledWith(expect.anything(), 'os', expect.anything())
    })

    it('shows a dash for the change when a row has no comparison', async () => {
        api.getUsageBreakdown.mockResolvedValue({ ...breakdown, rows: [{ ...breakdown.rows[0], compare: null }] })
        renderPage()
        expect(await screen.findByLabelText('Sem comparação disponível para este período')).toHaveTextContent('—')
    })

    it('lists the codes without use in the period', async () => {
        renderPage()
        expect(await screen.findByRole('heading', { name: 'Sem uso no período' })).toBeInTheDocument()
        const row = (await screen.findByText('4321')).closest('tr') as HTMLElement
        expect(within(row).getByText('Basso')).toBeInTheDocument()
        expect(within(row).getByText('Nunca')).toBeInTheDocument()
    })

    it('adds a filter chip when a brand row is clicked, and refetches with it', async () => {
        const user = userEvent.setup()
        api.getUsageBreakdown.mockResolvedValue({ ...breakdown, rows: [{ ...breakdown.rows[0], key: BRAND_ID, label: 'Alfa' }] })
        renderPage('/reports/usage?dim=brand')
        await user.click(await screen.findByRole('button', { name: 'Alfa' }))
        expect(await screen.findByText('Marca: Alfa')).toBeInTheDocument()
        await waitFor(() => {
            expect(api.getUsageSummary.mock.calls.at(-1)?.[0].filters.brandId).toBe(BRAND_ID)
            expect(api.getInactiveCodes.mock.calls.at(-1)?.[0].filters.brandId).toBe(BRAND_ID)
        })
    })

    it('refetches against the same period a year ago when the comparison changes', async () => {
        const user = userEvent.setup()
        renderPage()
        await screen.findByText('Detalhamento')
        await pickOption(user, 'Comparar com', 'Mesmo período do ano passado')
        await waitFor(() => {
            const q = api.getUsageSummary.mock.calls.at(-1)?.[0]
            expect(q.compareFrom.slice(0, 4)).toBe(String(Number(q.from.slice(0, 4)) - 1))
        })
    })

    it('shows a load error with a retry', async () => {
        api.getUsageSummary.mockRejectedValueOnce(new Error('boom'))
        const user = userEvent.setup()
        renderPage()
        expect(await screen.findByText('Não foi possível carregar o relatório.')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: /tentar/i }))
        expect(await screen.findByText('Detalhamento')).toBeInTheDocument()
    })

    it('reports an invalid query for a 400 on the breakdown', async () => {
        api.getUsageBreakdown.mockRejectedValue(new ApiError('bad', 400, 'invalid_report_query'))
        renderPage()
        expect(await screen.findByText('O período ou o filtro escolhido não é válido.')).toBeInTheDocument()
    })

    it('keeps the inactive list failing on its own without hiding the rest', async () => {
        api.getInactiveCodes.mockRejectedValue(new Error('boom'))
        renderPage()
        expect(await screen.findByText('Detalhamento')).toBeInTheDocument()
        expect(await screen.findByText('Não foi possível carregar o relatório.')).toBeInTheDocument()
        expect(screen.getByRole('group', { name: 'Totais do período' })).toBeInTheDocument()
    })
})
