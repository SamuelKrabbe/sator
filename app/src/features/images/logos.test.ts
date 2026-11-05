import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { textOf } from '@/test/blob'
import { deleteAllLogos, getCachedLogo, getLogoEpoch, saveLogo } from './storage/logoCache'
import * as logoCache from './storage/logoCache'

const { getImageURLMock } = vi.hoisted(() => ({ getImageURLMock: vi.fn() }))
vi.mock('./api', () => ({ getImageURL: getImageURLMock }))
// Envolve o cache real para um teste fazer uma leitura falhar como dados de site bloqueados fazem.
vi.mock('./storage/logoCache', async (importOriginal) => {
    const real = await importOriginal<typeof import('./storage/logoCache')>()
    return { ...real, getCachedLogo: vi.fn(real.getCachedLogo) }
})

import { getLogoDataUrl } from './logos'

const fetchMock = vi.fn()
const realFetch = globalThis.fetch

const png = () => new Blob(['png-bytes'], { type: 'image/png' })
const okResponse = () => ({ ok: true, status: 200, blob: async () => png() }) as unknown as Response

beforeEach(async () => {
    await deleteAllLogos()
    getImageURLMock.mockReset().mockResolvedValue({ url: 'https://r2/logo.png', expires_at: '' })
    fetchMock.mockReset().mockResolvedValue(okResponse())
    globalThis.fetch = fetchMock as unknown as typeof fetch
    vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
    globalThis.fetch = realFetch
})

describe('getLogoDataUrl', () => {
    it('answers from the cached bytes without touching the network', async () => {
        await saveLogo('img-1', png(), 'brand-1', getLogoEpoch())

        const url = await getLogoDataUrl('img-1', 'brand-1')

        expect(url).toMatch(/^data:image\/png;base64,/)
        expect(getImageURLMock).not.toHaveBeenCalled()
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('on a miss resolves the presigned url, fetches it, stores the bytes and returns a data url', async () => {
        const url = await getLogoDataUrl('img-1', 'brand-1')

        expect(getImageURLMock).toHaveBeenCalledWith('img-1')
        expect(fetchMock).toHaveBeenCalledWith('https://r2/logo.png', { cache: 'no-store' })
        expect(url).toMatch(/^data:image\/png;base64,/)
        expect(await textOf(await getCachedLogo('img-1', 'brand-1'))).toBe('png-bytes')
    })

    it('treats bytes cached for another brand as a miss', async () => {
        await saveLogo('img-1', png(), 'brand-1', getLogoEpoch())

        await getLogoDataUrl('img-1', 'brand-2')

        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(await getCachedLogo('img-1', 'brand-2')).not.toBeNull()
    })

    // Dados de site bloqueados fazem openDB rejeitar; o relatório ainda precisa do logo.
    it('falls through to the network when the cache read fails', async () => {
        vi.mocked(logoCache.getCachedLogo).mockRejectedValueOnce(new Error('IndexedDB blocked'))

        const url = await getLogoDataUrl('img-1', 'brand-1')

        expect(url).toMatch(/^data:image\/png;base64,/)
        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(console.warn).toHaveBeenCalled()
    })

    it('throws when there is no cache and the presigned url cannot be had', async () => {
        getImageURLMock.mockRejectedValue(new TypeError('Failed to fetch'))

        await expect(getLogoDataUrl('img-1', 'brand-1')).rejects.toThrow()
    })

    it('throws when the bytes cannot be fetched, and caches nothing', async () => {
        fetchMock.mockResolvedValue({ ok: false, status: 403 } as Response)

        await expect(getLogoDataUrl('img-1', 'brand-1')).rejects.toThrow(/403/)
        expect(await getCachedLogo('img-1', 'brand-1')).toBeNull()
    })

    it('shares one request between concurrent callers', async () => {
        await Promise.all([getLogoDataUrl('img-1', 'brand-1'), getLogoDataUrl('img-1', 'brand-1')])

        expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    // Bytes que chegam depois do logout sobreviveriam à sessão que os buscou.
    it('does not store bytes whose fetch finished after the cache was cleared', async () => {
        let release!: () => void
        fetchMock.mockImplementation(() => new Promise<Response>((resolve) => {
            release = () => resolve(okResponse())
        }))

        const pending = getLogoDataUrl('img-1', 'brand-1')
        await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled())
        await deleteAllLogos()
        release()
        await pending

        expect(await getCachedLogo('img-1', 'brand-1')).toBeNull()
    })
})
