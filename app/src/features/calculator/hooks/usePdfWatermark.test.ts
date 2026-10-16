import { describe, expect, it, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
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
vi.mock('@/features/images', () => ({ getImageURL: getImageURLMock }))
vi.mock('@/features/partners', () => ({ getPartnerByID: getPartnerByIDMock }))

beforeEach(() => {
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

describe('usePdfWatermark at generate time', () => {
    beforeEach(() => {
        getPartnerByIDMock.mockReset()
        authState.partner = { id: 'p1', logo_image_id: 'plogo-1', website_url: 'https://store.com.br', logo_plate: 'dark' } as typeof authState.partner
    })

    // The session already holds the partner, cached offline by AuthProvider; asking
    // the server again is what sent an offline report to the bundled Basso logo.
    it('uses the partner the session holds instead of refetching it', async () => {
        const { result } = renderHook(() => usePdfWatermark(false))

        const { watermarkData } = await result.current.resolveForGeneration()

        expect(getPartnerByIDMock).not.toHaveBeenCalled()
        expect(getImageURLMock).toHaveBeenCalledWith('plogo-1')
        expect(watermarkData.partnerWebsiteUrl).toBe('https://store.com.br')
        expect(watermarkData.partnerLogoPlate).toBe('dark')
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
