/// <reference types="node" />
import { describe, it, expect } from 'vitest'
import { logoPlateBg, contrastRatio, analyseInk, sampleDimensions, SAMPLE_MAX_DIM, PLATE_SWATCHES } from './logoPlate'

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

// It used to push one [r,g,b] array per ink pixel into two lists, and mean()
// then allocated another per pixel in its reduce. A server-capped 1024x1024
// logo cost 122MB of garbage and 173ms on the main thread; a raw 5000x5000 file
// picked in the upload dialog cost 1.5GB and 3.1s, which is the freeze.
// The margin here is wide on purpose: the signal is two orders of magnitude.
it('analyses a megapixel of ink without allocating per-pixel', () => {
    const px = 1024 * 1024
    const data = new Uint8ClampedArray(px * 4)
    for (let i = 0; i < px; i += 1) {
        data[i * 4] = i % 256
        data[i * 4 + 1] = 40
        data[i * 4 + 2] = 90
        data[i * 4 + 3] = 255
    }

    const before = process.memoryUsage().heapUsed
    const result = analyseInk(data)
    const grewMB = (process.memoryUsage().heapUsed - before) / 1024 / 1024

    expect(result.inkPixels).toBe(px)
    expect(grewMB).toBeLessThan(20)
})

// The dialogs measure the raw file the user just picked, which the server has
// not capped yet. Sampling it at its natural size is what put seconds of frozen
// main thread behind a logo upload.
describe('sampleDimensions', () => {
    // Anything already stored went through the API's 1024 bounding box, so every
    // existing logo is measured exactly as before.
    it('leaves artwork within the cap untouched', () => {
        expect(sampleDimensions(1024, 1024, SAMPLE_MAX_DIM)).toEqual({ width: 1024, height: 1024 })
        expect(sampleDimensions(300, 80, SAMPLE_MAX_DIM)).toEqual({ width: 300, height: 80 })
    })

    it('never upscales a small logo', () => {
        expect(sampleDimensions(16, 16, SAMPLE_MAX_DIM)).toEqual({ width: 16, height: 16 })
    })

    it('fits the longer side to the cap and keeps the aspect ratio', () => {
        expect(sampleDimensions(5000, 5000, 1024)).toEqual({ width: 1024, height: 1024 })
        expect(sampleDimensions(4000, 1000, 1024)).toEqual({ width: 1024, height: 256 })
        expect(sampleDimensions(1000, 4000, 1024)).toEqual({ width: 256, height: 1024 })
    })

    // A wordmark on one row still has to survive the reduction, so a side may
    // never collapse to zero and take its ink population with it.
    it('keeps a side of at least one pixel for extreme aspect ratios', () => {
        expect(sampleDimensions(20000, 3, 1024)).toEqual({ width: 1024, height: 1 })
    })

    it('matches the bounding box the API stores, so a preview measures what will be uploaded', () => {
        expect(SAMPLE_MAX_DIM).toBe(1024)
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
