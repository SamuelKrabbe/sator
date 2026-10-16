import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CreditsContext } from './context'
import { BUNDLED_CREDITS } from './footerCredits'
import type { Credit } from './types'
import { useFooterCredits } from './useFooterCredits'

const { getLogoDataUrlMock } = vi.hoisted(() => ({ getLogoDataUrlMock: vi.fn() }))
vi.mock('@/features/images/logos', () => ({ getLogoDataUrl: getLogoDataUrlMock }))
vi.mock('@/features/auth', () => ({ useAuth: () => ({ brand: { id: 'brand-1' } }) }))

const acme: Credit = { id: 'a', position: 0, partner_id: null, name: 'Acme', logo_image_id: 'img-a', logo_plate: 'light', website_url: null }

function mount(credits: Credit[] | null) {
    const wrapper = ({ children }: { children: ReactNode }) => (
        <CreditsContext.Provider value={{ credits }}>{children}</CreditsContext.Provider>
    )
    return renderHook(() => useFooterCredits(), { wrapper })
}

beforeEach(() => {
    getLogoDataUrlMock.mockReset().mockResolvedValue('data:acme')
})

describe('useFooterCredits', () => {
    it('shows nothing until the cache has been read', () => {
        expect(mount(null).result.current).toBeNull()
    })

    it('shows the bundled pair when no credit is configured or none was ever fetched', () => {
        expect(mount([]).result.current).toBe(BUNDLED_CREDITS)
    })

    // Not the bundled pair first: that would flash Basso and MHM on every launch.
    it('waits for the configured logos, then shows them', async () => {
        const { result } = mount([acme])
        expect(result.current).toBeNull()
        await waitFor(() => expect(result.current?.map((c) => c.logo)).toEqual(['data:acme']))
    })
})
