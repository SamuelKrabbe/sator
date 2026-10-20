import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { PageHeaderProvider } from '@/components/layout/PageHeaderContext'
import { AuthContext } from '@/features/auth'
import { ApiError } from '@/lib/api'
import { render, screen, userEvent, waitFor, within } from '@/test/utils'
import type { DetailItem, NegotiationDetail } from '../types/report'
import { NegotiationDetailPage } from './NegotiationDetailPage'

const api = vi.hoisted(() => ({ getNegotiation: vi.fn(), anonymizeNegotiation: vi.fn() }))
vi.mock('../api/negotiationReports', () => api)

function item(position: number, name: string): DetailItem {
    return {
        position, cultivar_name: name, standard_ref: 'std-1', standard_name: 'Padrão MAPA', plantation_method: 'throw',
        quantity_mode: 'weight', area_ha: 10, volume_kg: 250, value: 1800, calculation: {
            form: { cultivarName: name, plantationMethod: 'throw', purityPoint: '80', weightPerHectare: '25', pricePerKg: '7,2' },
            result: { pureAndViableSeedsPerM2: '321', pms: '5,2' },
        },
    }
}

function detail(overrides: Partial<NegotiationDetail> = {}): NegotiationDetail {
    return {
        id: 'n1', partner_brand_id: 'pb', partner_id: 'p', brand_id: 'b', code: '1234', partner_name: 'Basso', brand_name: 'Alfa',
        kind: 'calculation', format: 'pdf', delivery: 'shared', currency: 'BRL', client_name: 'Ana Souza', farm_name: 'Boa Vista', city: 'Sorriso',
        state: 'MT', country: 'BR', delivered_at: '2026-10-15T15:00:00Z', received_at: '2026-10-15T15:00:05Z', anonymized_at: null,
        sends: 1, deliveries: [{ id: 'n1', format: 'pdf', delivery: 'shared', delivered_at: '2026-10-15T15:00:00Z' }],
        items: [item(0, 'BRS Piatã')], ...overrides,
    }
}

function renderPage(superuser = true) {
    return render(
        <MemoryRouter initialEntries={['/reports/negotiations/n1']}>
            <AuthContext.Provider value={{ user: null, userIsSuperuser: superuser, isAuthenticated: true, isLoading: false, handleLogout: () => { }, setUser: () => { }, refetchUser: () => { } }}>
                <PageHeaderProvider>
                    <Routes>
                        <Route path="/reports/negotiations/:id" element={<NegotiationDetailPage />} />
                    </Routes>
                </PageHeaderProvider>
            </AuthContext.Provider>
        </MemoryRouter>,
    )
}

describe('NegotiationDetailPage', () => {
    beforeEach(() => {
        Object.values(api).forEach((m) => m.mockReset())
        api.getNegotiation.mockResolvedValue(detail())
    })

    it('names a single send in the header, with no list, and shows who, where and what', async () => {
        renderPage()
        expect(await screen.findByText(/PDF enviado em 15\/10\/2026/)).toBeInTheDocument()
        expect(screen.queryByRole('list', { name: 'Envios' })).not.toBeInTheDocument()
        expect(screen.getByText('Basso · Alfa · 1234')).toBeInTheDocument()
        expect(screen.getByText('Sorriso/MT · BR')).toBeInTheDocument()
        expect(screen.getByText('BRS Piatã')).toBeInTheDocument()
        expect(screen.getByText('Padrão MAPA')).toBeInTheDocument()
        expect(screen.getByText('A lanço')).toBeInTheDocument()
        expect(screen.getByText('Ponto de pureza (%)')).toBeInTheDocument()
    })

    it('lists every send of the quote, oldest first, with its own label', async () => {
        api.getNegotiation.mockResolvedValue(detail({
            sends: 2,
            deliveries: [
                { id: 'n1', format: 'summary', delivery: 'copied', delivered_at: '2026-10-15T15:00:00Z' },
                { id: 'n2', format: 'pdf', delivery: 'downloaded', delivered_at: '2026-10-17T13:30:00Z' },
            ],
        }))
        renderPage()
        expect(await screen.findByText(/Primeiro envio em 15\/10\/2026/)).toBeInTheDocument()
        const rows = within(screen.getByRole('list', { name: 'Envios' })).getAllByRole('listitem')
        expect(rows).toHaveLength(2)
        expect(rows[0]).toHaveTextContent('Resumo · Copiado')
        // Date first, so it lines up under the first column of facts like a log.
        expect(rows[0].firstElementChild).toHaveTextContent('15/10/2026')
        expect(rows[0]).toHaveTextContent('15/10/2026')
        expect(rows[1]).toHaveTextContent('PDF · Baixado')
        expect(rows[1]).toHaveTextContent('17/10/2026')
    })

    it('flags a late registration', async () => {
        api.getNegotiation.mockResolvedValue(detail({ received_at: '2026-10-16T09:00:00Z' }))
        renderPage()
        expect(await screen.findByText(/Registrada em 16\/10\/2026.*depois do envio/)).toBeInTheDocument()
    })

    it('shows the quote format and falls back to the unnamed client', async () => {
        api.getNegotiation.mockResolvedValue(detail({
            format: 'summary', delivery: 'copied', client_name: '', farm_name: '',
            deliveries: [{ id: 'n1', format: 'summary', delivery: 'copied', delivered_at: '2026-10-15T15:00:00Z' }],
        }))
        renderPage()
        expect(await screen.findByText(/Resumo copiado em 15\/10\/2026/)).toBeInTheDocument()
        expect(screen.queryByText(/PDF/)).not.toBeInTheDocument()
        expect(screen.getByText('Formato').nextSibling).toHaveTextContent('Resumo')
        expect(screen.getAllByText('Sem nome').length).toBeGreaterThan(0)
    })

    it('formats results like the app and hides the ones the method does not use or that repeat an input', async () => {
        const raw = item(0, 'BRS Piatã')
        raw.calculation = {
            form: { cultivarName: 'BRS Piatã' },
            result: { pms: '21.53', investmentPerHectare: '170', pureAndViableSeedsPerM2: '37.50580585229911', establishedPlantsPerM2: '4.25', establishedPlantsPerLinearM: 'NaN' },
        }
        api.getNegotiation.mockResolvedValue(detail({ items: [raw] }))
        renderPage()
        expect((await screen.findByText('Investimento por hectare')).nextSibling).toHaveTextContent('R$ 170,00')
        // The cultivar and standard already give the PMS, or the input above it does.
        expect(screen.queryByText('PMS')).not.toBeInTheDocument()
        expect(screen.getByText('Sementes puras viáveis por m²').nextSibling).toHaveTextContent(/^38$/)
        expect(screen.getByText('Plantas estabelecidas por m²').nextSibling).toHaveTextContent(/^4,3$/)
        expect(screen.queryByText('Plantas estabelecidas por metro linear')).not.toBeInTheDocument()
    })

    it('shows both items of a comparison', async () => {
        api.getNegotiation.mockResolvedValue(detail({ kind: 'comparison', items: [item(0, 'BRS Piatã'), item(1, 'Marandu')] }))
        renderPage()
        expect(await screen.findByText('Cultivar A: BRS Piatã')).toBeInTheDocument()
        expect(screen.getByText('Cultivar B: Marandu')).toBeInTheDocument()
    })

    it('still renders a calculation of an unexpected shape, with its raw keys', async () => {
        const odd = item(0, 'BRS Piatã')
        odd.calculation = { somethingNew: 42 }
        api.getNegotiation.mockResolvedValue(detail({ items: [odd] }))
        renderPage()
        expect(await screen.findByText('somethingNew')).toBeInTheDocument()
        expect(screen.getByText('42')).toBeInTheDocument()
    })

    it('anonymises after a confirmation and then shows the cleared names', async () => {
        api.anonymizeNegotiation.mockResolvedValue(undefined)
        const user = userEvent.setup()
        renderPage()
        await user.click(await screen.findByRole('button', { name: 'Anonimizar' }))
        const dialog = await screen.findByRole('dialog')
        expect(dialog).toHaveTextContent('Anonimizar esta negociação?')
        expect(api.anonymizeNegotiation).not.toHaveBeenCalled()
        api.getNegotiation.mockResolvedValue(detail({ client_name: '', farm_name: '', anonymized_at: '2026-10-19T12:00:00Z' }))
        await user.click(within(dialog).getByRole('button', { name: 'Anonimizar' }))
        await waitFor(() => expect(api.anonymizeNegotiation).toHaveBeenCalledWith('n1'))
        expect(await screen.findByText(/Anonimizada em 19\/10\/2026/)).toBeInTheDocument()
        expect(screen.queryByText('Ana Souza')).not.toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Anonimizar' })).not.toBeInTheDocument())
    })

    it('offers no anonymise button to a non-superuser', async () => {
        renderPage(false)
        await screen.findByText(/PDF enviado em/)
        expect(screen.queryByRole('button', { name: 'Anonimizar' })).not.toBeInTheDocument()
    })

    it('says so when the negotiation does not exist', async () => {
        api.getNegotiation.mockRejectedValue(new ApiError('not found', 404, 'negotiation_not_found'))
        renderPage()
        expect(await screen.findByText('Negociação não encontrada.')).toBeInTheDocument()
    })

    it('leads back to the list with a labelled button from lg, where no app bar arrow is', async () => {
        api.getNegotiation.mockResolvedValue(detail())
        const wide = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
            matches: true, media: query, onchange: null, addListener: () => { }, removeListener: () => { },
            addEventListener: () => { }, removeEventListener: () => { }, dispatchEvent: () => false,
        }))
        try {
            renderPage()
            const back = await screen.findByRole('link', { name: 'Voltar para Negociações' })
            expect(back).toHaveAttribute('href', '/reports/negotiations')
            expect(back).toHaveTextContent('Negociações')
        } finally {
            wide.mockRestore()
        }
    })

    it('leaves the way back to the app bar below lg', async () => {
        api.getNegotiation.mockResolvedValue(detail())
        renderPage()
        await screen.findByText(/PDF enviado em/)
        expect(screen.queryByRole('link', { name: /Negociações/ })).toBeNull()
    })
})
