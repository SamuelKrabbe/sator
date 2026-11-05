import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const getImageURL = vi.fn()
const getImageURLs = vi.fn()

vi.mock('@/features/images/api', () => ({
  getImageURL: (...args: unknown[]) => getImageURL(...args),
  getImageURLs: (...args: unknown[]) => getImageURLs(...args),
}))

const STORAGE_KEY = 'sator-image-urls'

const inAnHour = () => new Date(Date.now() + 60 * 60 * 1000).toISOString()
const anHourAgo = () => new Date(Date.now() - 60 * 60 * 1000).toISOString()

// O cache do módulo é de nível superior, então cada teste precisa de uma cópia nova.
async function loadHooks() {
  vi.resetModules()
  return import('./useImageURL')
}

beforeEach(() => {
  localStorage.clear()
  getImageURL.mockReset()
  getImageURLs.mockReset()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useImageURL persistence', () => {
  it('serves a stored url without hitting the network', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ 'img-1': { url: 'https://cdn/one.png', expiresAt: Date.parse(inAnHour()) } }),
    )
    const { useImageURL } = await loadHooks()

    const { result } = renderHook(() => useImageURL('img-1'))

    expect(result.current.url).toBe('https://cdn/one.png')
    expect(result.current.isLoading).toBe(false)
    expect(getImageURL).not.toHaveBeenCalled()
  })

  it('writes a resolved url through to storage', async () => {
    getImageURL.mockResolvedValue({ url: 'https://cdn/two.png', expires_at: inAnHour() })
    const { useImageURL } = await loadHooks()

    const { result } = renderHook(() => useImageURL('img-2'))
    await waitFor(() => expect(result.current.url).toBe('https://cdn/two.png'))

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    expect(stored['img-2'].url).toBe('https://cdn/two.png')
  })

  it('drops an expired stored url and refetches', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ 'img-3': { url: 'https://cdn/stale.png', expiresAt: Date.parse(anHourAgo()) } }),
    )
    getImageURL.mockResolvedValue({ url: 'https://cdn/fresh.png', expires_at: inAnHour() })
    const { useImageURL } = await loadHooks()

    const { result } = renderHook(() => useImageURL('img-3'))
    await waitFor(() => expect(result.current.url).toBe('https://cdn/fresh.png'))

    expect(getImageURL).toHaveBeenCalledWith('img-3')
  })

  it('still resolves when storage is unavailable', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    getImageURL.mockResolvedValue({ url: 'https://cdn/four.png', expires_at: inAnHour() })
    const { useImageURL } = await loadHooks()

    const { result } = renderHook(() => useImageURL('img-4'))

    await waitFor(() => expect(result.current.url).toBe('https://cdn/four.png'))
  })

  it('ignores a corrupt storage payload', async () => {
    localStorage.setItem(STORAGE_KEY, 'not json')
    getImageURL.mockResolvedValue({ url: 'https://cdn/five.png', expires_at: inAnHour() })
    const { useImageURL } = await loadHooks()

    const { result } = renderHook(() => useImageURL('img-5'))

    await waitFor(() => expect(result.current.url).toBe('https://cdn/five.png'))
  })
})

describe('useImageURLs resolution state', () => {
  it('reports an id as resolving until its batch settles', async () => {
    let settle: (value: Record<string, { url: string; expires_at: string }>) => void = () => {}
    getImageURLs.mockReturnValue(
      new Promise<Record<string, { url: string; expires_at: string }>>((resolve) => {
        settle = resolve
      }),
    )
    const { useImageURLs } = await loadHooks()

    const { result } = renderHook(() => useImageURLs(['img-6']))
    expect(result.current.isResolving('img-6')).toBe(true)

    settle({ 'img-6': { url: 'https://cdn/six.png', expires_at: inAnHour() } })
    await waitFor(() => expect(result.current.urls['img-6']).toBe('https://cdn/six.png'))
    expect(result.current.isResolving('img-6')).toBe(false)
  })

  // Uma imagem apagada ou proibida simplesmente falta na resposta. Sem a marca de
  // tentativa, quem a consome mostraria um skeleton para sempre.
  it('stops resolving an id the batch never returned', async () => {
    getImageURLs.mockResolvedValue({})
    const { useImageURLs } = await loadHooks()

    const { result } = renderHook(() => useImageURLs(['img-7']))

    await waitFor(() => expect(result.current.isResolving('img-7')).toBe(false))
    expect(result.current.urls['img-7']).toBeUndefined()
  })

  it('stops resolving when the batch request fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    getImageURLs.mockRejectedValue(new Error('offline'))
    const { useImageURLs } = await loadHooks()

    const { result } = renderHook(() => useImageURLs(['img-8']))

    await waitFor(() => expect(result.current.isResolving('img-8')).toBe(false))
  })

  it('never reports a missing id as resolving', async () => {
    const { useImageURLs } = await loadHooks()

    const { result } = renderHook(() => useImageURLs([null, undefined]))

    expect(result.current.isResolving(null)).toBe(false)
    expect(result.current.isResolving(undefined)).toBe(false)
    expect(getImageURLs).not.toHaveBeenCalled()
  })
})
