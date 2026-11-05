/// <reference types="node" />
import { describe, it, expect } from 'vitest'
import { logoPlateBg, contrastRatio, analyseInk, sampleDimensions, SAMPLE_MAX_DIM, PLATE_SWATCHES } from './logoPlate'

describe('logoPlateBg', () => {
    it('paints a dark-plate entity on the fixed dark plate', () => {
        expect(logoPlateBg('dark')).toBe('logoPlateDark')
    })

    // Registros em cache e linhas gravadas antes de a coluna existir não têm placa, e todos foram
    // renderizados na clara.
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

    // Os números medidos do Sementes Germano Golden, o logo que motivou isto: a metade verde
    // segura nas duas placas, o logotipo só na escura.
    it('measures the wordmark as illegible on white and legible on the dark plate', () => {
        expect(contrastRatio('#AACEBB', '#FFFFFF')).toBeLessThan(2)
        expect(contrastRatio('#AACEBB', '#151A16')).toBeGreaterThan(7)
    })
})

// Um pixel RGBA por entrada, para a fixture se ler como lista de cores.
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

    // A razão de ser do painel: nomear a placa em que toda população de tinta passa no AA, para o
    // staff escolher um valor em vez de adivinhar por uma miniatura.
    it('recommends the dark plate when light ink fails on white', () => {
        const result = analyseInk(pixels([170, 206, 187, 255], [23, 139, 81, 255]))
        expect(result.recommendedPlate).toBe('dark')
    })

    it('recommends the light plate for artwork that is all dark ink', () => {
        const result = analyseInk(pixels([23, 139, 81, 255], [0, 0, 0, 255]))
        expect(result.recommendedPlate).toBe('light')
    })

    // Um arquivo sem pixel transparente é um retângulo preenchido, então a placa escura o mostra
    // como caixa branca em volta do logo.
    it('reports artwork that carries no transparency at all', () => {
        expect(analyseInk(pixels([255, 255, 255, 255], [0, 0, 0, 255])).hasTransparency).toBe(false)
    })

    it('reports artwork whose background was left transparent', () => {
        expect(analyseInk(pixels([255, 255, 255, 0], [0, 0, 0, 255])).hasTransparency).toBe(true)
    })
})

// Um array [r,g,b] por pixel de tinta custava 1.5GB e 3.1s num arquivo cru de 5000px: o
// travamento. A margem é larga de propósito; o sinal é de duas ordens de grandeza.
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

// Os diálogos medem o arquivo cru escolhido, que o servidor ainda não limitou.
describe('sampleDimensions', () => {
    // Tudo que já está gravado passou pela caixa de 1024 da API, então todo logo existente é
    // medido exatamente como antes.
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

    // Um logotipo numa linha ainda precisa sobreviver à redução, então um lado nunca pode cair a
    // zero e levar junto sua população de tinta.
    it('keeps a side of at least one pixel for extreme aspect ratios', () => {
        expect(sampleDimensions(20000, 3, 1024)).toEqual({ width: 1024, height: 1 })
    })

    it('matches the bounding box the API stores, so a preview measures what will be uploaded', () => {
        expect(SAMPLE_MAX_DIM).toBe(1024)
    })
})

describe('PLATE_SWATCHES', () => {
    // Cada amostra é uma superfície onde um logo realmente cai, então o hex tem de ser o que essa
    // superfície pinta, não um role de tema que segue o console.
    it('carries fixed hexes for the light and dark plates', () => {
        expect(PLATE_SWATCHES.map((s) => s.plate)).toEqual(['light', 'dark'])
        expect(PLATE_SWATCHES[0].hex).toBe('#FFFFFF')
        expect(PLATE_SWATCHES[1].hex).toBe('#151A16')
    })
})
