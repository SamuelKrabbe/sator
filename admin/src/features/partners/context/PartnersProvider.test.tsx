import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { EventsContext } from '@/features/events'
import { PartnersProvider, usePartners } from '@/features/partners'

const { getAllPartnerBrandsMock } = vi.hoisted(() => ({ getAllPartnerBrandsMock: vi.fn() }))

vi.mock('@/features/partners/api', () => ({
    getAllPartnerBrands: getAllPartnerBrandsMock,
    getDefaultBrsBrandInfo: vi.fn().mockResolvedValue(null),
    suggestPartnerBrandCode: vi.fn().mockResolvedValue('1234'),
}))

function wrapper({ children }: { children: ReactNode }) {
    return (
        <EventsContext.Provider value={{ lastEvent: null, error: null }}>
            <PartnersProvider>{children}</PartnersProvider>
        </EventsContext.Provider>
    )
}

beforeEach(() => {
    vi.clearAllMocks()
    getAllPartnerBrandsMock.mockResolvedValue([])
})

describe('PartnersProvider', () => {
    // Os dois alimentam os effects de reset dos diálogos de formulário; uma identidade nova por render apaga um formulário aberto.
    it('keeps the dialog callbacks stable across its own re-renders', async () => {
        const { result } = renderHook(() => usePartners(), { wrapper })
        const { suggestCode, getDefaultBrsBrandInfo } = result.current

        getAllPartnerBrandsMock.mockResolvedValue([{ id: 'c1' }])
        await act(async () => { await result.current.refetchCodes() })

        expect(result.current.allCodes).toHaveLength(1)
        expect(result.current.suggestCode).toBe(suggestCode)
        expect(result.current.getDefaultBrsBrandInfo).toBe(getDefaultBrsBrandInfo)
    })
})
