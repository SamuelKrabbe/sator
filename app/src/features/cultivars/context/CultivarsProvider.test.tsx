import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import { screen, waitFor, userEvent, loginAs, acceptLegalTerms } from '@/test/utils'
import { buildCultivarGroups } from './cultivarGroups'

// O Select do Chakra precisa destes shims do jsdom para abrir, o mesmo bloco de
// SPVCalculator.test.tsx.
if (typeof Element.prototype.hasPointerCapture !== 'function') {
    Element.prototype.hasPointerCapture = () => false
}
if (typeof Element.prototype.setPointerCapture !== 'function') {
    Element.prototype.setPointerCapture = vi.fn()
}
if (typeof Element.prototype.releasePointerCapture !== 'function') {
    Element.prototype.releasePointerCapture = vi.fn()
}
if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver
}
if (typeof globalThis.IntersectionObserver === 'undefined') {
    globalThis.IntersectionObserver = class {
        root = null
        rootMargin = ''
        thresholds: number[] = []
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
            return []
        }
    } as unknown as typeof IntersectionObserver
}

const {
    loginMock,
    getPartnerByIDMock,
    getCultivarsMock,
    getCultivarsWithDetailsMock,
    getStandardsMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getStandardsMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
}))

vi.mock('@/features/partners/api', () => ({
    getPartnerByID: getPartnerByIDMock,
}))

vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
    getCultivarDetailsByCultivarID: vi.fn().mockResolvedValue(null),
}))

vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
}))

const brand = {
    id: 'brand-1',
    name: 'Brand One',
    code: 'ABCD',
    partner_id: 'partner-1',
} as AuthBrandResponse

const cultivar = { id: 'c1', name: 'Cultivar One', is_brs: false }

describe('buildCultivarGroups', () => {
    it('groups cultivar options by the trade genus, alphabetically, unclassified last', () => {
        const groups = buildCultivarGroups([
            { id: '1', name: 'Mombaça', species_genus: 'Panicum' },
            { id: '2', name: 'Marandu', species_genus: 'Brachiaria' },
            { id: '3', name: 'Sem espécie', species_genus: null },
            { id: '4', name: 'Basilisk', species_genus: 'Brachiaria' },
        ], 'Outras')

        // Brachiaria e Panicum — os nomes que o mercado usa. "Urochloa" e "Megathyrsus"
        // ficam armazenados, mas nunca podem chegar à tela de um cliente.
        expect(groups.map((g) => g.label)).toEqual(['Brachiaria', 'Panicum', 'Outras'])
        expect(groups[0].options.map((o) => o.label)).toEqual(['Basilisk', 'Marandu'])
    })
})

describe('CultivarsProvider', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        localStorage.clear()
        acceptLegalTerms()

        loginMock.mockResolvedValue(brand)
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner One' })
        getStandardsMock.mockResolvedValue([])
    })

    // Protege a lista vazia: o provider fazia bootstrap sem autenticação e nunca tentava
    // de novo quando o cookie de sessão chegava.
    it('issues no cultivar request until a brand exists, then loads once', async () => {
        // Montado acima do router, ele disparava sem autenticação, levava um 401 e rodava de novo —
        // duas idas e voltas por cold start. Agora espera a marca da sessão.
        getCultivarsMock.mockResolvedValue([cultivar])
        getCultivarsWithDetailsMock.mockResolvedValue([{ ...cultivar, details: null }])

        await loginAs('ABCD')

        const user = userEvent.setup()
        await waitFor(() => expect(screen.getAllByRole('combobox').length).toBeGreaterThan(0))
        await user.click(screen.getAllByRole('combobox')[0])

        expect(await screen.findByRole('option', { name: cultivar.name })).toBeInTheDocument()
        expect(getCultivarsMock).toHaveBeenCalledTimes(1)
        expect(getCultivarsWithDetailsMock).toHaveBeenCalledTimes(1)
    })
})
