import { describe, expect, it } from 'vitest'
import { distinctLogos, layoutFooterLogos, loadLogos } from './logoRow'
import { pdfLayoutSpec } from './layout'

const BASSO = '/logos/basso/basso.png'
const logo = (source: string) => ({ dataUrl: `data:${source}`, source })
// Serves only the listed URLs; everything else fails as an expired presign would.
const fetchOnly = (ok: string[]) => async (url: string) => {
    if (!ok.includes(url)) throw new Error(`unreachable: ${url}`)
    return `data:${url}`
}

describe('loadLogos', () => {
    it('stamps one Basso when both logos fail', async () => {
        const got = await loadLogos([
            { url: 'https://img/store', fallback: BASSO },
            { url: 'https://img/brand', fallback: BASSO },
        ], fetchOnly([BASSO]))
        expect(got?.map((l) => l.source)).toEqual([BASSO])
    })

    it('refuses a BRS report whose licensed logo fails', async () => {
        const got = await loadLogos([
            { url: 'https://img/store', fallback: BASSO },
            { url: 'https://img/licensed', fallback: null },
        ], fetchOnly(['https://img/store', BASSO]))
        expect(got).toBeNull()
    })

    it('uses the stand-in for a slot that has no URL at all', async () => {
        const got = await loadLogos([{ url: null, fallback: BASSO }], fetchOnly([BASSO]))
        expect(got?.map((l) => l.source)).toEqual([BASSO])
    })
})

describe('loadLogos links', () => {
    it('links a loaded logo to its site and a stand-in to the stand-in’s site', async () => {
        const got = await loadLogos([
            { url: 'https://img/store', fallback: BASSO, link: 'https://store.com.br', fallbackLink: 'https://basso' },
            { url: 'https://img/brand', fallback: BASSO, fallbackLink: 'https://basso' },
        ], fetchOnly(['https://img/store', BASSO]))
        expect(got?.map((l) => [l.source, l.link])).toEqual([['https://img/store', 'https://store.com.br'], [BASSO, 'https://basso']])
    })

    it('leaves a logo with no site unlinked', async () => {
        const got = await loadLogos([{ url: 'https://img/brand', fallback: null }], fetchOnly(['https://img/brand']))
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
    const a4 = pdfLayoutSpec('a4')
    const mobile = pdfLayoutSpec('mobile')

    it('centres the row and caps a wide wordmark', () => {
        const { logoHeight, logoMaxWidth, logoGap } = a4.footer
        const slots = layoutFooterLogos([1, 10], a4)
        expect(slots[0].width).toBeCloseTo(logoHeight)
        expect(slots[1].width).toBe(logoMaxWidth)
        expect(slots[1].height).toBeCloseTo(logoMaxWidth / 10)
        const total = slots[0].width + logoGap + slots[1].width
        expect(slots[0].x).toBeCloseTo((a4.pageWidth - total) / 2)
    })

    it('shrinks a row that would overrun the phone page, keeping it centred', () => {
        const slots = layoutFooterLogos([10, 10, 10, 10], mobile)
        const last = slots[slots.length - 1]

        expect(slots[0].x).toBeGreaterThanOrEqual(mobile.marginX - 0.001)
        expect(last.x + last.width).toBeLessThanOrEqual(mobile.pageWidth - mobile.marginX + 0.001)
        expect(slots[0].x).toBeCloseTo(mobile.pageWidth - (last.x + last.width))
        expect(slots[0].height).toBeLessThan(mobile.footer.logoMaxWidth / 10)
    })

    it('leaves a row that fits the phone page at its natural size', () => {
        const slots = layoutFooterLogos([1, 4], mobile)

        expect(slots[0].width).toBeCloseTo(mobile.footer.logoHeight)
        expect(slots[1].width).toBeCloseTo(mobile.footer.logoMaxWidth)
    })
})
