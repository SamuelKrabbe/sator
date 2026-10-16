import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchImageAsDataUrl } from './chrome'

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
