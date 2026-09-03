import { describe, it, expect } from 'vitest'
import { logoPlateBg, contrastRatio, analyseInk, PLATE_SWATCHES } from './logoPlate'

describe('logoPlateBg', () => {
    it('paints a dark-plate entity on the fixed dark plate', () => {
        expect(logoPlateBg('dark')).toBe('logoPlateDark')
    })

    // Cached records and rows written before the column existed carry no plate,
    // and light is what every one of them was rendered on.
    it('falls back to the light plate for a missing value', () => {
        expect(logoPlateBg(undefined)).toBe('logoPlate')
        expect(logoPlateBg('light')).toBe('logoPlate')
    })
})

describe('contrastRatio', () => {
    it('reports 21:1 for black on white', () => {
        expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1)
    })

    it('reports 1:1 for a colour against itself', () => {
        expect(contrastRatio('#178B51', '#178B51')).toBeCloseTo(1, 2)
    })

    // The measured numbers for Sementes Germano Golden, the logo that prompted
    // this: the green half holds on both plates, the wordmark only on the dark.
    it('measures the wordmark as illegible on white and legible on the dark plate', () => {
        expect(contrastRatio('#AACEBB', '#FFFFFF')).toBeLessThan(2)
        expect(contrastRatio('#AACEBB', '#151A16')).toBeGreaterThan(7)
    })
})

// One RGBA pixel per entry, so a fixture reads as a list of colours.
function pixels(...colors: [number, number, number, number][]): Uint8ClampedArray {
    return new Uint8ClampedArray(colors.flat())
}

describe('analyseInk', () => {
    it('ignores fully transparent pixels', () => {
        const result = analyseInk(pixels([255, 0, 0, 0], [0, 0, 0, 255]))
        expect(result.inkPixels).toBe(1)
        expect(result.darkInk).toEqual('#000000')
    })

    it('reports no ink for artwork that is entirely transparent', () => {
        const result = analyseInk(pixels([12, 34, 56, 0]))
        expect(result.inkPixels).toBe(0)
        expect(result.darkInk).toBeNull()
        expect(result.lightInk).toBeNull()
    })

    it('splits ink into a dark and a light population', () => {
        const result = analyseInk(pixels([0, 0, 0, 255], [255, 255, 255, 255]))
        expect(result.darkInk).toBe('#000000')
        expect(result.lightInk).toBe('#FFFFFF')
    })

    // The whole point of the panel: name the plate where every ink population
    // clears AA, so staff pick a value instead of guessing at a thumbnail.
    it('recommends the dark plate when light ink fails on white', () => {
        const result = analyseInk(pixels([170, 206, 187, 255], [23, 139, 81, 255]))
        expect(result.recommendedPlate).toBe('dark')
    })

    it('recommends the light plate for artwork that is all dark ink', () => {
        const result = analyseInk(pixels([23, 139, 81, 255], [0, 0, 0, 255]))
        expect(result.recommendedPlate).toBe('light')
    })

    // A file with no transparent pixel is a filled rectangle, so the dark plate
    // will show it as a white box around the logo.
    it('reports artwork that carries no transparency at all', () => {
        expect(analyseInk(pixels([255, 255, 255, 255], [0, 0, 0, 255])).hasTransparency).toBe(false)
    })

    it('reports artwork whose background was left transparent', () => {
        expect(analyseInk(pixels([255, 255, 255, 0], [0, 0, 0, 255])).hasTransparency).toBe(true)
    })
})

describe('PLATE_SWATCHES', () => {
    // Each swatch is a surface a logo really lands on, so its hex has to be the
    // one that surface paints — not a theme role that follows the console.
    it('carries fixed hexes for the light and dark plates', () => {
        expect(PLATE_SWATCHES.map((s) => s.plate)).toEqual(['light', 'dark'])
        expect(PLATE_SWATCHES[0].hex).toBe('#FFFFFF')
        expect(PLATE_SWATCHES[1].hex).toBe('#151A16')
    })
})
