import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { SAMPLE_MAX_DIM } from '@/utils/logoPlate'
import { useLogoFacts } from './logoInk'

interface RecordedContext {
    smoothing?: boolean
    quality?: string
    drawnTo?: { width: number; height: number }
    readFrom?: { width: number; height: number }
}

// jsdom ships no 2d context, so measureInk would bail before touching any of
// this. The stub records what it was asked to do.
function stubCanvas(recorded: RecordedContext) {
    const ctx = {
        set imageSmoothingEnabled(value: boolean) { recorded.smoothing = value },
        set imageSmoothingQuality(value: string) { recorded.quality = value },
        drawImage: (_img: unknown, _x: number, _y: number, width: number, height: number) => {
            recorded.drawnTo = { width, height }
        },
        getImageData: (_x: number, _y: number, width: number, height: number) => {
            recorded.readFrom = { width, height }
            return { data: new Uint8ClampedArray(width * height * 4) }
        },
    }
    return vi
        .spyOn(HTMLCanvasElement.prototype, 'getContext')
        .mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
}

// A probe whose src setter resolves immediately at the given natural size.
function stubImage(naturalWidth: number, naturalHeight: number) {
    class ProbeImage {
        crossOrigin = ''
        onload: (() => void) | null = null
        onerror: (() => void) | null = null
        naturalWidth = naturalWidth
        naturalHeight = naturalHeight
        set src(_value: string) {
            queueMicrotask(() => this.onload?.())
        }
    }
    vi.stubGlobal('Image', ProbeImage)
}

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

describe('useLogoFacts', () => {
    // The upload dialogs measure the file the user just picked, which the API's
    // 1024 bounding box has not been applied to yet. Reading it at its natural
    // size froze the tab for seconds and spiked the heap into the gigabytes.
    it('samples an oversized file within the cap the API stores', async () => {
        const recorded: RecordedContext = {}
        stubCanvas(recorded)
        stubImage(5000, 2500)

        const { result } = renderHook(() => useLogoFacts('blob:local-file'))

        await waitFor(() => expect(result.current).not.toBeNull())
        expect(recorded.drawnTo).toEqual({ width: SAMPLE_MAX_DIM, height: SAMPLE_MAX_DIM / 2 })
        expect(recorded.readFrom).toEqual({ width: SAMPLE_MAX_DIM, height: SAMPLE_MAX_DIM / 2 })
        // The facts still describe the real artwork, not the sample.
        expect(result.current?.width).toBe(5000)
        expect(result.current?.height).toBe(2500)
    })

    it('reads an already-stored logo at its full size', async () => {
        const recorded: RecordedContext = {}
        stubCanvas(recorded)
        stubImage(800, 300)

        const { result } = renderHook(() => useLogoFacts('https://example.com/logo.png'))

        await waitFor(() => expect(result.current).not.toBeNull())
        expect(recorded.readFrom).toEqual({ width: 800, height: 300 })
    })

    // Nearest-neighbour drops a wordmark thinner than ~3 rows in a 5000px file,
    // and a lost population flips the recommendation to the invisible-wordmark
    // answer. Averaging cannot lose one.
    it('downscales by averaging, never by point sampling', async () => {
        const recorded: RecordedContext = {}
        stubCanvas(recorded)
        stubImage(4000, 4000)

        const { result } = renderHook(() => useLogoFacts('blob:local-file'))

        await waitFor(() => expect(result.current).not.toBeNull())
        expect(recorded.smoothing).toBe(true)
        expect(recorded.quality).toBe('high')
    })
})
