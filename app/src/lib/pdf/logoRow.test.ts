import { describe, expect, it } from 'vitest'
import {
    distinctLogos,
    FOOTER_CREDITS,
    layoutFooterLogos,
    loadLogos,
    FOOTER_LOGO_HEIGHT_MM,
    FOOTER_LOGO_MAX_WIDTH_MM,
    FOOTER_LOGO_GAP_MM,
} from './logoRow'
import { BASSO_WEBSITE_URL, MHM_WEBSITE_URL } from '@/constants/credits'

const BASSO = '/logos/basso/basso.png'
const logo = (source: string) => ({ dataUrl: `data:${source}`, plate: 'light' as const, source })
// Serves only the listed URLs; everything else fails as an expired presign would.
const fetchOnly = (ok: string[]) => async (url: string) => {
    if (!ok.includes(url)) throw new Error(`unreachable: ${url}`)
    return `data:${url}`
}

describe('loadLogos', () => {
    it('stamps one Basso when both logos fail', async () => {
        const got = await loadLogos([
            { url: 'https://img/store', plate: 'light', fallback: BASSO },
            { url: 'https://img/brand', plate: 'dark', fallback: BASSO },
        ], fetchOnly([BASSO]))
        expect(got?.map((l) => l.source)).toEqual([BASSO])
    })

    it('refuses a BRS report whose licensed logo fails', async () => {
        const got = await loadLogos([
            { url: 'https://img/store', plate: 'light', fallback: BASSO },
            { url: 'https://img/licensed', plate: 'light', fallback: null },
        ], fetchOnly(['https://img/store', BASSO]))
        expect(got).toBeNull()
    })

    it('keeps a loaded logo\u2019s plate and paints the stand-in light', async () => {
        const got = await loadLogos([
            { url: 'https://img/store', plate: 'dark', fallback: BASSO },
            { url: 'https://img/brand', plate: 'dark', fallback: BASSO },
        ], fetchOnly(['https://img/store', BASSO]))
        expect(got?.map((l) => [l.source, l.plate])).toEqual([['https://img/store', 'dark'], [BASSO, 'light']])
    })

    it('uses the stand-in for a slot that has no URL at all', async () => {
        const got = await loadLogos([{ url: null, plate: 'light', fallback: BASSO }], fetchOnly([BASSO]))
        expect(got?.map((l) => l.source)).toEqual([BASSO])
    })
})

describe('loadLogos links', () => {
    it('links a loaded logo to its site and a stand-in to the stand-in’s site', async () => {
        const got = await loadLogos([
            { url: 'https://img/store', plate: 'light', fallback: BASSO, link: 'https://store.com.br', fallbackLink: 'https://basso' },
            { url: 'https://img/brand', plate: 'light', fallback: BASSO, fallbackLink: 'https://basso' },
        ], fetchOnly(['https://img/store', BASSO]))
        expect(got?.map((l) => [l.source, l.link])).toEqual([['https://img/store', 'https://store.com.br'], [BASSO, 'https://basso']])
    })

    it('leaves a logo with no site unlinked', async () => {
        const got = await loadLogos([{ url: 'https://img/brand', plate: 'light', fallback: null }], fetchOnly(['https://img/brand']))
        expect(got?.[0].link).toBeUndefined()
    })
})

describe('distinctLogos', () => {
    it('keeps order and every distinct logo', () => {
        expect(distinctLogos([logo('mhm'), logo('store'), logo('mhm'), logo('brand')]).map((l) => l.source))
            .toEqual(['mhm', 'store', 'brand'])
    })
})

describe('layoutFooterLogos', () => {
    it('centres the row and caps a wide wordmark', () => {
        const slots = layoutFooterLogos([1, 10], 210)
        expect(slots[0].width).toBeCloseTo(FOOTER_LOGO_HEIGHT_MM)
        expect(slots[1].width).toBe(FOOTER_LOGO_MAX_WIDTH_MM)
        expect(slots[1].height).toBeCloseTo(FOOTER_LOGO_MAX_WIDTH_MM / 10)
        const total = slots[0].width + FOOTER_LOGO_GAP_MM + slots[1].width
        expect(slots[0].x).toBeCloseTo((210 - total) / 2)
    })
})

describe('FOOTER_CREDITS', () => {
    // The footer credits the distributor and the producer only; seller and brand are the watermark's.
    it('is Basso then MHM, each linked to its site', () => {
        expect(FOOTER_CREDITS.map((c) => [c.source, c.link])).toEqual([
            ['/logos/basso/basso_160.png', BASSO_WEBSITE_URL],
            ['/logos/mhm/mhm_160.png', MHM_WEBSITE_URL],
        ])
    })
})
