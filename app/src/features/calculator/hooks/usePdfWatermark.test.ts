import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { BUNDLED_FOOTER_ITEMS, replaceFooterEntries } from '@/features/footer'
import { deleteAllLogos, getLogoEpoch, saveLogo } from '@/features/images'
import { usePdfWatermark } from './usePdfWatermark'

const { authState, getBrsBrandMock, getImageURLMock, getPartnerByIDMock } = vi.hoisted(() => ({
    authState: {
        brand: {
            id: 'brand-1',
            name: 'Own Brand',
            logo_image_id: 'logo-1',
            partner_id: 'p1',
            can_sell_brs: true,
        },
        partner: { id: 'p1', logo_image_id: 'plogo-1' },
    },
    getBrsBrandMock: vi.fn(),
    getImageURLMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
}))

vi.mock('@/features/auth', () => ({
    useAuth: () => authState,
    SessionExpiredError: class SessionExpiredError extends Error { },
}))
vi.mock('@/features/brs', () => ({ getBrsBrand: getBrsBrandMock }))
vi.mock('@/features/images/api', () => ({ getImageURL: getImageURLMock }))
vi.mock('@/features/partners', () => ({ getPartnerByID: getPartnerByIDMock }))

const fetchMock = vi.fn()
const realFetch = globalThis.fetch

const logoBlob = () => new Blob(['logo-bytes'], { type: 'image/png' })

afterEach(() => {
    globalThis.fetch = realFetch
})

beforeEach(async () => {
    await deleteAllLogos()
    await replaceFooterEntries([])
    fetchMock.mockReset().mockImplementation(async () => ({ ok: true, status: 200, blob: async () => logoBlob() }))
    globalThis.fetch = fetchMock as unknown as typeof fetch
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    getBrsBrandMock.mockReset().mockResolvedValue(null)
    getImageURLMock.mockReset().mockResolvedValue({ url: 'https://cdn/logo.png' })
    authState.brand.can_sell_brs = true
})

describe('usePdfWatermark for a licensed brand', () => {
    // The server resolves this brand to itself, so the round trip only re-derives
    // what the session already knows.
    it('resolves the watermark without calling getBrsBrand', async () => {
        const { result } = renderHook(() => usePdfWatermark(true))

        await waitFor(() => expect(result.current.brsWatermarkData).not.toBeNull())
        expect(getBrsBrandMock).not.toHaveBeenCalled()
        expect(getImageURLMock).toHaveBeenCalledWith('logo-1')
    })

    // The regression this guards: a null brsBrand leaves brsUnavailable true, which
    // disables Generate for every licensed brand.
    it('keeps Generate enabled and names the session brand in the warning', async () => {
        const { result } = renderHook(() => usePdfWatermark(true))

        await waitFor(() => expect(result.current.brsUnavailable).toBe(false))
        expect(result.current.brsBrand?.name).toBe('Own Brand')
    })

    it('still resolves the holder over the network when the brand is not licensed', async () => {
        authState.brand.can_sell_brs = false
        getBrsBrandMock.mockResolvedValue({
            id: 'brs-1',
            name: 'Ponto Alto',
            partner_logo_image_id: 'x',
            brand_logo_image_id: 'brs-logo',
        })

        const { result } = renderHook(() => usePdfWatermark(true))

        await waitFor(() => expect(result.current.brsBrand?.name).toBe('Ponto Alto'))
        expect(getImageURLMock).toHaveBeenCalledWith('brs-logo')
    })
})

describe('usePdfWatermark first render', () => {
    // A reshare starts the moment loading reads false; a first render reporting
    // false let it race the logo and fail on a BRS cultivar.
    it('reports loading on the very first render of a BRS report', () => {
        const seen: boolean[] = []
        renderHook(() => {
            const state = usePdfWatermark(true)
            seen.push(state.isBrsLoading)
            return state
        })

        expect(seen[0]).toBe(true)
    })
})

describe('usePdfWatermark at generate time', () => {
    beforeEach(() => {
        getPartnerByIDMock.mockReset()
        authState.partner = { id: 'p1', logo_image_id: 'plogo-1', website_url: 'https://store.com.br' } as typeof authState.partner
    })

    // The session already holds the partner, cached offline by AuthProvider; asking
    // the server again is what sent an offline report to the bundled Basso logo.
    it('uses the partner the session holds instead of refetching it', async () => {
        const { result } = renderHook(() => usePdfWatermark(false))

        const { watermarkData } = await result.current.resolveForGeneration()

        expect(getPartnerByIDMock).not.toHaveBeenCalled()
        expect(getImageURLMock).toHaveBeenCalledWith('plogo-1')
        expect(watermarkData.partnerWebsiteUrl).toBe('https://store.com.br')
    })

    it('fetches the partner only when the session has not loaded it yet', async () => {
        authState.partner = null as unknown as typeof authState.partner
        getPartnerByIDMock.mockResolvedValue({ id: 'p1', logo_image_id: 'plogo-1', website_url: 'https://fetched.com.br' })
        const { result } = renderHook(() => usePdfWatermark(false))

        const { watermarkData } = await result.current.resolveForGeneration()

        expect(getPartnerByIDMock).toHaveBeenCalledWith('p1')
        expect(watermarkData.partnerWebsiteUrl).toBe('https://fetched.com.br')
    })
})

describe('usePdfWatermark footer entries', () => {
    // Offline in the field: the footer entries and their logos both come from the cache.
    it('puts the cached list in the report footer, logos from the logo cache', async () => {
        await replaceFooterEntries([{ id: 'c1', position: 0, partner_id: null, name: 'Acme', logo_image_id: 'clogo-1', logo_plate: 'dark', website_url: 'https://acme.example' }])
        await saveLogo('clogo-1', logoBlob(), 'brand-1', getLogoEpoch())
        getImageURLMock.mockRejectedValue(new TypeError('Failed to fetch'))
        const { result } = renderHook(() => usePdfWatermark(false))

        const { footerItems } = await result.current.resolveForGeneration()

        expect(footerItems).toEqual([expect.objectContaining({ name: 'Acme', plate: 'dark', link: 'https://acme.example' })])
        expect(footerItems[0].logo).toMatch(/^data:image\/png;base64,/)
    })

    it('shows Basso then MHM when the footer entries were never fetched', async () => {
        const { result } = renderHook(() => usePdfWatermark(false))
        const { footerItems } = await result.current.resolveForGeneration()
        expect(footerItems).toBe(BUNDLED_FOOTER_ITEMS)
    })
})

describe('usePdfWatermark offline', () => {
    beforeEach(() => {
        authState.partner = { id: 'p1', logo_image_id: 'plogo-1' } as typeof authState.partner
        authState.brand.can_sell_brs = false
    })

    // Both calls need the network; before the cache an offline report carried the
    // bundled Basso logos instead of the seller's own.
    it('stamps the cached partner and brand logos when the presigned url cannot be had', async () => {
        await saveLogo('plogo-1', logoBlob(), 'brand-1', getLogoEpoch())
        await saveLogo('logo-1', logoBlob(), 'brand-1', getLogoEpoch())
        getImageURLMock.mockRejectedValue(new TypeError('Failed to fetch'))
        const { result } = renderHook(() => usePdfWatermark(false))

        const { watermarkData } = await result.current.resolveForGeneration()

        expect(watermarkData.partnerLogoUrl).toMatch(/^data:image\/png;base64,/)
        expect(watermarkData.partnerBrandLogoUrl).toMatch(/^data:image\/png;base64,/)
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('falls back to empty urls, which the report turns into the bundled logos, when nothing is cached', async () => {
        getImageURLMock.mockRejectedValue(new TypeError('Failed to fetch'))
        const { result } = renderHook(() => usePdfWatermark(false))

        const { watermarkData } = await result.current.resolveForGeneration()

        expect(watermarkData.partnerLogoUrl).toBe('')
        expect(watermarkData.partnerBrandLogoUrl).toBe('')
    })

    it('resolves a licensed brand\'s logo from the cache offline', async () => {
        authState.brand.can_sell_brs = true
        await saveLogo('logo-1', logoBlob(), 'brand-1', getLogoEpoch())
        getImageURLMock.mockRejectedValue(new TypeError('Failed to fetch'))

        const { result } = renderHook(() => usePdfWatermark(true))

        await waitFor(() => expect(result.current.brsWatermarkData).not.toBeNull())
        expect(result.current.brsWatermarkData?.partnerBrandLogoUrl).toMatch(/^data:image\/png;base64,/)
        expect(result.current.brsError).toBeNull()
    })

    // An approximate brand mark on a BRS report is the compliance failure, so no
    // cache and no network still refuses.
    it('still refuses a BRS report when the licensed logo is neither cached nor reachable', async () => {
        authState.brand.can_sell_brs = true
        getImageURLMock.mockRejectedValue(new TypeError('Failed to fetch'))

        const { result } = renderHook(() => usePdfWatermark(true))

        await waitFor(() => expect(result.current.brsError).toBe('logo-failed'))
        expect(result.current.brsUnavailable).toBe(true)
    })
})

