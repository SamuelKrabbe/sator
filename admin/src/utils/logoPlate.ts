// Uploaded artwork is fixed ink that cannot be recoloured, so the plate behind a
// logo is chosen per entity rather than per theme. Kept in step with the API's
// image.LogoPlate values by hand; there are two and they never grow.
export type LogoPlate = 'light' | 'dark'

// Fixed hexes, not theme roles: a swatch has to show the plate the artwork will
// really sit on, whichever theme the console happens to be in.
export const PLATE_SWATCHES: { plate: LogoPlate; hex: string }[] = [
    { plate: 'light', hex: '#FFFFFF' },
    { plate: 'dark', hex: '#151A16' },
]

// The bounding box image.ProcessLogo fits every upload into. Sampling at the
// same size means a preview measures the artwork that will actually be stored,
// and that every already-uploaded logo is measured at its full resolution.
export const SAMPLE_MAX_DIM = 1024

// Fits artwork into a square bounding box without upscaling. The dialogs measure
// the file the user just picked, which no cap has been applied to yet.
export function sampleDimensions(
    width: number,
    height: number,
    maxDim: number,
): { width: number; height: number } {
    const longest = Math.max(width, height)
    if (longest <= maxDim) return { width, height }

    const scale = maxDim / longest
    // A side that rounds to zero would drop its ink population entirely — a
    // one-row wordmark is exactly the case this panel exists to catch.
    return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
    }
}

// Below this, a pixel is the transparent background the logo was drawn on.
const MIN_ALPHA = 16
// Splits ink into the population a light plate serves and the one it kills.
const DARK_INK_MAX_LUMINANCE = 0.25
// WCAG 2.2 AA for large text and graphics, which is what a logo is.
const AA_LARGE = 3

export function logoPlateBg(plate: string | undefined): string {
    return plate === 'dark' ? 'logoPlateDark' : 'logoPlate'
}

function channelLuminance(value: number): number {
    const v = value / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

function relativeLuminance(r: number, g: number, b: number): number {
    return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b)
}

function parseHex(hex: string): [number, number, number] {
    const value = hex.replace('#', '')
    return [
        parseInt(value.slice(0, 2), 16),
        parseInt(value.slice(2, 4), 16),
        parseInt(value.slice(4, 6), 16),
    ]
}

function toHex(r: number, g: number, b: number): string {
    const pair = (n: number) => Math.round(n).toString(16).padStart(2, '0').toUpperCase()
    return `#${pair(r)}${pair(g)}${pair(b)}`
}

export function contrastRatio(foreground: string, background: string): number {
    const fg = relativeLuminance(...parseHex(foreground))
    const bg = relativeLuminance(...parseHex(background))
    const [lighter, darker] = fg > bg ? [fg, bg] : [bg, fg]
    return (lighter + 0.05) / (darker + 0.05)
}

export interface InkAnalysis {
    inkPixels: number
    /** Mean colour of each ink population, or null when the artwork has none. */
    darkInk: string | null
    lightInk: string | null
    /** Worst-population contrast on each plate, so neither half is averaged away. */
    contrast: Record<LogoPlate, number>
    recommendedPlate: LogoPlate
    /** Whether the recommended plate clears AA for every population present. */
    passesAA: boolean
    /** False means the file is a filled rectangle, which the dark plate frames in white. */
    hasTransparency: boolean
}

// Running totals per population rather than a list of pixels: keeping one
// [r,g,b] array per ink pixel cost 122MB and 173ms for a 1024x1024 logo, and a
// raw file picked in the upload dialog is not capped at 1024.
class InkPopulation {
    count = 0
    private r = 0
    private g = 0
    private b = 0

    add(r: number, g: number, b: number): void {
        this.count += 1
        this.r += r
        this.g += g
        this.b += b
    }

    mean(): string | null {
        if (this.count === 0) return null
        return toHex(this.r / this.count, this.g / this.count, this.b / this.count)
    }
}

// Takes raw RGBA rather than a canvas so the maths is testable without a DOM.
export function analyseInk(data: Uint8ClampedArray): InkAnalysis {
    const dark = new InkPopulation()
    const light = new InkPopulation()
    let hasTransparency = false

    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < MIN_ALPHA) {
            hasTransparency = true
            continue
        }
        const r = data[i]
        const g = data[i + 1]
        const b = data[i + 2]
        if (relativeLuminance(r, g, b) < DARK_INK_MAX_LUMINANCE) dark.add(r, g, b)
        else light.add(r, g, b)
    }

    const darkInk = dark.mean()
    const lightInk = light.mean()
    const populations = [darkInk, lightInk].filter((ink): ink is string => ink !== null)

    // The worst population decides: a plate that serves one half and kills the
    // other is what put an invisible wordmark in production.
    const worstOn = (plateHex: string) =>
        populations.length === 0
            ? 0
            : Math.min(...populations.map((ink) => contrastRatio(ink, plateHex)))

    const contrast = Object.fromEntries(
        PLATE_SWATCHES.map(({ plate, hex }) => [plate, worstOn(hex)]),
    ) as Record<LogoPlate, number>
    // Ties go to light: it is the default, and switching a logo that reads fine
    // on both is churn.
    const recommendedPlate: LogoPlate = contrast.dark > contrast.light ? 'dark' : 'light'

    return {
        inkPixels: dark.count + light.count,
        darkInk,
        lightInk,
        contrast,
        recommendedPlate,
        passesAA: contrast[recommendedPlate] >= AA_LARGE,
        hasTransparency,
    }
}
