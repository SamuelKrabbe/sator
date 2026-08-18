import { describe, expect, it, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { usePdfWatermark } from './usePdfWatermark'

const { authState, getBrsBrandMock, getImageURLMock } = vi.hoisted(() => ({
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
}))

vi.mock('@/features/auth', () => ({
    useAuth: () => authState,
    SessionExpiredError: class SessionExpiredError extends Error { },
}))
vi.mock('@/features/brs', () => ({ getBrsBrand: getBrsBrandMock }))
vi.mock('@/features/images', () => ({ getImageURL: getImageURLMock }))
vi.mock('@/features/partners', () => ({ getPartnerByID: vi.fn() }))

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
