import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { authState, getLogoDataUrlMock, getBrsBrandMock } = vi.hoisted(() => ({
    authState: {
        brand: { id: 'brand-1', logo_image_id: 'logo-1', can_sell_brs: false } as Record<string, unknown> | null,
        partner: { id: 'p1', logo_image_id: 'plogo-1' } as Record<string, unknown> | null,
    },
    getLogoDataUrlMock: vi.fn(),
    getBrsBrandMock: vi.fn(),
}))

vi.mock('@/features/auth', () => ({ useAuth: () => authState }))
vi.mock('@/features/images', () => ({ getLogoDataUrl: getLogoDataUrlMock }))
vi.mock('@/features/brs', () => ({ getBrsBrand: getBrsBrandMock }))

import { useWarmReportLogos } from './useWarmReportLogos'

beforeEach(() => {
    authState.brand = { id: 'brand-1', logo_image_id: 'logo-1', can_sell_brs: false }
    authState.partner = { id: 'p1', logo_image_id: 'plogo-1' }
    getLogoDataUrlMock.mockReset().mockResolvedValue('data:image/png;base64,AA==')
    getBrsBrandMock.mockReset().mockResolvedValue({ brand_logo_image_id: 'brs-logo' })
})

describe('useWarmReportLogos', () => {
    // The first report usually comes later, in a field with no signal.
    it('caches the seller, brand and licensed BRS logos as soon as a brand is signed in', async () => {
        renderHook(() => useWarmReportLogos())

        await waitFor(() => expect(getLogoDataUrlMock).toHaveBeenCalledWith('brs-logo', 'brand-1'))
        expect(getLogoDataUrlMock).toHaveBeenCalledWith('plogo-1', 'brand-1')
        expect(getLogoDataUrlMock).toHaveBeenCalledWith('logo-1', 'brand-1')
        expect(getBrsBrandMock).toHaveBeenCalledWith('brand-1')
    })

    it('needs no BRS lookup for a brand that holds the licence itself', async () => {
        authState.brand = { id: 'brand-1', logo_image_id: 'logo-1', can_sell_brs: true }
        renderHook(() => useWarmReportLogos())

        await waitFor(() => expect(getLogoDataUrlMock).toHaveBeenCalledTimes(2))
        expect(getBrsBrandMock).not.toHaveBeenCalled()
    })

    it('does nothing while no brand is signed in', () => {
        authState.brand = null
        renderHook(() => useWarmReportLogos())

        expect(getLogoDataUrlMock).not.toHaveBeenCalled()
        expect(getBrsBrandMock).not.toHaveBeenCalled()
    })

    it('keeps a failed warm-up to a warning', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        getLogoDataUrlMock.mockRejectedValue(new TypeError('Failed to fetch'))
        getBrsBrandMock.mockRejectedValue(new TypeError('Failed to fetch'))
        renderHook(() => useWarmReportLogos())

        await waitFor(() => expect(warn).toHaveBeenCalledTimes(3))
        warn.mockRestore()
    })
})
