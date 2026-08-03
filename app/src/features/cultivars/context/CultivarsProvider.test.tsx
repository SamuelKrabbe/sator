import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import { screen, waitFor, userEvent, loginAs, acceptLegalTerms } from '@/test/utils'

// Chakra's Select needs these jsdom shims to open, same block as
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
    getPartnersMock,
    getCultivarsMock,
    getCultivarsWithDetailsMock,
    getStandardsMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getPartnersMock: vi.fn(),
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
    getPartners: getPartnersMock,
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

describe('CultivarsProvider', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        localStorage.clear()
        acceptLegalTerms()

        loginMock.mockResolvedValue(brand)
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner One' })
        getPartnersMock.mockResolvedValue([])
        getStandardsMock.mockResolvedValue([])
    })

    // Regression: the provider bootstrapped once on mount — while the user was
    // still unauthenticated on /sign-in — and never retried once the session
    // cookie landed, so the cultivar list stayed empty until a manual reload.
    // A wrong implementation leaves the dropdown with no options at all.
    it('loads cultivars after login even when the pre-login fetch was unauthorized', async () => {
        // First call is the pre-login one and 401s; every later call is
        // authenticated. Sequencing it in the mock rather than swapping mocks
        // mid-test avoids racing the provider's own refetch.
        const unauthorized = new Error('401 authentication required')
        getCultivarsMock.mockRejectedValueOnce(unauthorized).mockResolvedValue([cultivar])
        getCultivarsWithDetailsMock
            .mockRejectedValueOnce(unauthorized)
            .mockResolvedValue([{ ...cultivar, details: null }])

        await loginAs('ABCD')

        const user = userEvent.setup()
        await waitFor(() => expect(screen.getAllByRole('combobox').length).toBeGreaterThan(0))
        await user.click(screen.getAllByRole('combobox')[0])

        expect(await screen.findByRole('option', { name: cultivar.name })).toBeInTheDocument()
    })
})
