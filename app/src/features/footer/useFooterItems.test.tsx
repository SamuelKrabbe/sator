import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FooterEntriesContext } from './context'
import { BUNDLED_FOOTER_ITEMS } from './footerItems'
import type { FooterEntry } from './types'
import { useFooterItems } from './useFooterItems'

const { getLogoDataUrlMock } = vi.hoisted(() => ({ getLogoDataUrlMock: vi.fn() }))
vi.mock('@/features/images/logos', () => ({ getLogoDataUrl: getLogoDataUrlMock }))
vi.mock('@/features/auth', () => ({ useAuth: () => ({ brand: { id: 'brand-1' } }) }))

const acme: FooterEntry = { id: 'a', position: 0, partner_id: null, name: 'Acme', logo_image_id: 'img-a', logo_plate: 'light', website_url: null }

function mount(entries: FooterEntry[] | null) {
    const wrapper = ({ children }: { children: ReactNode }) => (
        <FooterEntriesContext.Provider value={{ entries }}>{children}</FooterEntriesContext.Provider>
    )
    return renderHook(() => useFooterItems(), { wrapper })
}

beforeEach(() => {
    getLogoDataUrlMock.mockReset().mockResolvedValue('data:acme')
})

describe('useFooterItems', () => {
    it('shows nothing until the cache has been read', () => {
        expect(mount(null).result.current).toBeNull()
    })

    it('shows the bundled pair when no entry is configured or none was ever fetched', () => {
        expect(mount([]).result.current).toBe(BUNDLED_FOOTER_ITEMS)
    })

    // Not the bundled pair first: that would flash Basso and MHM on every launch.
    it('waits for the configured logos, then shows them', async () => {
        const { result } = mount([acme])
        expect(result.current).toBeNull()
        await waitFor(() => expect(result.current?.map((c) => c.logo)).toEqual(['data:acme']))
    })
})
