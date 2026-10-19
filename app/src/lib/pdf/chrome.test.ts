import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsPDF } from 'jspdf'
import { dictionaries, interpolate, lookup, type DictKey, type Language } from '@/i18n'
import { PDF_COLORS, clientNoticeLines, drawHeader, fetchImageAsDataUrl } from './chrome'
import { pdfLayoutSpec } from './layout'

const realFetch = globalThis.fetch

afterEach(() => {
    globalThis.fetch = realFetch
})

describe('fetchImageAsDataUrl', () => {
    // The CSP's connect-src has no data:, so a cached logo handed over as a data
    // url would be blocked in production if it went through fetch.
    it('returns a data url as is, without fetching it', async () => {
        const fetchMock = vi.fn()
        globalThis.fetch = fetchMock as unknown as typeof fetch
        const dataUrl = 'data:image/png;base64,AAAA'

        await expect(fetchImageAsDataUrl(dataUrl)).resolves.toBe(dataUrl)
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('fetches any other path and returns its bytes as a data url', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            blob: async () => new Blob(['x'], { type: 'image/png' }),
        })
        globalThis.fetch = fetchMock as unknown as typeof fetch

        await expect(fetchImageAsDataUrl('/logo.png')).resolves.toMatch(/^data:image\/png;base64,/)
        expect(fetchMock).toHaveBeenCalledWith('/logo.png')
    })

    it('throws on a failed response', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 404 }) as unknown as typeof fetch

        await expect(fetchImageAsDataUrl('/gone.png')).rejects.toThrow(/404/)
    })
})

describe('drawHeader', () => {
    const t = (key: string) => key
    const long = 'Fazenda Santa Maria do Sul de Baixo e Cima Ltda e Filhos'

    function drawn(layout: 'mobile' | 'a4', clientName: string, farmName: string, headline: string) {
        const spec = pdfLayoutSpec(layout)
        const doc = new jsPDF({ format: spec.format })
        const lines: { text: string; left: number; right: number; y: number }[] = []
        const original = doc.text.bind(doc)
        doc.text = ((text: string | string[], x: number, y: number, ...rest: unknown[]) => {
            const align = (rest[0] as { align?: string } | undefined)?.align ?? 'left'
            ;[text].flat().forEach((line) => {
                const width = doc.getTextWidth(String(line))
                const left = align === 'right' ? x - width : align === 'center' ? x - width / 2 : x
                lines.push({ text: String(line), y, left, right: left + width })
            })
            return (original as (...a: unknown[]) => unknown)(text, x, y, ...rest)
        }) as typeof doc.text
        const header = drawHeader(doc, headline, { clientName, farmName }, t as never, 'pt-BR', spec)
        return { header, lines, spec }
    }

    it.each(['mobile', 'a4'] as const)('keeps a long headline and client box inside the margins in %s', (layout) => {
        const { lines, spec } = drawn(layout, long, long, 'Brachiaria brizantha cv. Marandu Premium — Revestida Especial')

        for (const line of lines) {
            expect(line.left, line.text).toBeGreaterThanOrEqual(spec.marginX - 0.5)
            expect(line.right, line.text).toBeLessThanOrEqual(spec.pageWidth - spec.marginX + 0.5)
        }
    })

    it('puts the phone client box under the headline, and grows the band to hold it', () => {
        const without = drawn('mobile', '', '', 'Marandu')
        const withClient = drawn('mobile', long, long, 'Marandu')
        const headlineY = withClient.lines.find((l) => l.text === 'Marandu')!.y
        const clientY = withClient.lines.find((l) => l.text === 'pdf.client')!.y

        expect(clientY).toBeGreaterThan(headlineY)
        expect(withClient.header.headerHeight).toBeGreaterThan(without.header.headerHeight)
        expect(withClient.header.headerHeight).toBeLessThan(withClient.spec.pageHeight / 2)
    })

    it('keeps the A4 client box beside the headline', () => {
        const { lines } = drawn('a4', 'João Silva', '', 'Marandu')
        const headlineY = lines.find((l) => l.text === 'Marandu')!.y
        const client = lines.find((l) => l.text === 'pdf.client')!

        expect(client.y).toBeLessThan(headlineY)
        expect(client.left).toBeGreaterThan(pdfLayoutSpec('a4').pageWidth / 2)
    })
})

// WCAG AA for body text; the phone page leaves the neutral zebra fill and tinted footer out for this reason.
function luminance([r, g, b]: number[]) {
    const [lr, lg, lb] = [r, g, b].map((v) => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
}
function contrast(a: number[], b: number[]) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
}

describe('phone page colours', () => {
    const spec = pdfLayoutSpec('mobile')

    it('reads at 4.5:1 or better wherever body text sits', () => {
        expect(contrast(PDF_COLORS.text, PDF_COLORS.white)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(PDF_COLORS.textLight, PDF_COLORS.white)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(PDF_COLORS.accent, PDF_COLORS.primary)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(PDF_COLORS[spec.header.dateColor], PDF_COLORS.primary)).toBeGreaterThanOrEqual(4.5)
    })

    it('leaves the footer unfilled so its light text stays on white', () => {
        expect(spec.footer.fill).toBe(false)
        expect(spec.table.zebra).toBe(false)
    })
})

describe('clientNoticeLines', () => {
    const languages = Object.keys(dictionaries) as Language[]

    it.each(languages.flatMap((language) => (['mobile', 'a4'] as const).map((layout) => [language, layout] as const)))(
        'wraps the %s notice into the lines %s reserves for it',
        (language, layout) => {
            const spec = pdfLayoutSpec(layout)
            const doc = new jsPDF({ format: spec.format })
            const t = (key: DictKey, params?: Record<string, string | number>) =>
                interpolate(lookup(dictionaries[language], key), params)
            const lines = clientNoticeLines(doc, t, spec)

            expect(lines.length).toBeGreaterThan(0)
            expect(lines.length).toBeLessThanOrEqual(spec.footer.noticeLines)
            expect(lines.join(' ')).toContain('suporte.calculadoraspv@gmail.com')
        },
    )
})
