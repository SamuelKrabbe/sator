import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Credit } from './types'
import { BUNDLED_CREDITS, loadFooterCredits, resolveFooterCredits } from './footerCredits'
import { replaceCredits } from './storage'

const { getLogoDataUrlMock } = vi.hoisted(() => ({ getLogoDataUrlMock: vi.fn() }))
vi.mock('@/features/images/logos', () => ({ getLogoDataUrl: getLogoDataUrlMock }))

function credit(overrides: Partial<Credit>): Credit {
    return { id: 'c', position: 0, partner_id: null, name: 'C', logo_image_id: 'img-c', logo_plate: 'light', website_url: null, ...overrides }
}

beforeEach(async () => {
    await replaceCredits([])
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    getLogoDataUrlMock.mockReset().mockImplementation(async (id: string) => `data:image/png;base64,${id}`)
})

describe('resolveFooterCredits', () => {
    it('falls back to Basso then MHM when nothing is configured', async () => {
        const shown = await resolveFooterCredits([], 'brand-1')
        expect(shown.map((c) => [c.name, c.link])).toEqual([
            ['Basso Pancotte', 'https://bassopancotte.com.br'],
            ['MHM', 'https://www.instagram.com/mhmagro/'],
        ])
    })

    it('draws configured credits in order through the brand\'s logo cache', async () => {
        const shown = await resolveFooterCredits([
            credit({ id: 'a', name: 'Acme', logo_image_id: 'img-a', logo_plate: 'dark', website_url: 'https://acme.example' }),
            credit({ id: 'b', position: 1, name: 'Beta', logo_image_id: 'img-b' }),
        ], 'brand-1')

        expect(getLogoDataUrlMock).toHaveBeenCalledWith('img-a', 'brand-1')
        expect(shown).toEqual([
            { id: 'a', name: 'Acme', logo: 'data:image/png;base64,img-a', plate: 'dark', link: 'https://acme.example' },
            { id: 'b', name: 'Beta', logo: 'data:image/png;base64,img-b', plate: 'light', link: undefined },
        ])
    })

    it('leaves out a credit whose logo cannot be had', async () => {
        getLogoDataUrlMock.mockImplementation(async (id: string) => {
            if (id === 'img-a') throw new Error('offline, never cached')
            return `data:${id}`
        })
        const shown = await resolveFooterCredits([credit({ id: 'a', logo_image_id: 'img-a' }), credit({ id: 'b', logo_image_id: 'img-b' })], 'brand-1')
        expect(shown.map((c) => c.id)).toEqual(['b'])
    })

    // A blank footer credits nobody.
    it('falls back to the bundled pair when no logo can be had', async () => {
        getLogoDataUrlMock.mockRejectedValue(new Error('offline'))
        expect(await resolveFooterCredits([credit({})], 'brand-1')).toBe(BUNDLED_CREDITS)
    })
})

describe('loadFooterCredits', () => {
    it('reads the cached credits for a report', async () => {
        await replaceCredits([credit({ id: 'cached', name: 'Cached' })])
        expect((await loadFooterCredits('brand-1')).map((c) => c.name)).toEqual(['Cached'])
    })

    it('uses the bundled pair when the credits were never fetched', async () => {
        expect(await loadFooterCredits('brand-1')).toBe(BUNDLED_CREDITS)
    })
})
