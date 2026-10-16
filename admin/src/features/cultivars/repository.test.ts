import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CultivarDetailsResponse, CultivarResponse } from './types'
import { CultivarsRepository } from './repository'
import { cacheCultivarDetails, deleteCachedCultivarDetails, listCachedCultivarDetails } from './storage/cultivarDetailsStorage'

const { getByIDMock } = vi.hoisted(() => ({ getByIDMock: vi.fn() }))

vi.mock('@/features/cultivars/api', () => ({
  getCultivarWithDetailsByID: getByIDMock,
}))

const base = { id: 'c1', name: 'Marandu' } as CultivarResponse
const stale = { id: 'd1', cultivar_id: 'c1', rainfall_min_mm: 500 } as CultivarDetailsResponse
const fresh = { id: 'd1', cultivar_id: 'c1', rainfall_min_mm: 900 } as CultivarDetailsResponse

beforeEach(async () => {
  vi.clearAllMocks()
  await deleteCachedCultivarDetails()
})

describe('CultivarsRepository.refreshDetails', () => {
  it('returns the server record and replaces the stale cached one', async () => {
    await cacheCultivarDetails(stale)
    getByIDMock.mockResolvedValue({ ...base, details: fresh })

    await expect(CultivarsRepository.refreshDetails('c1')).resolves.toEqual(fresh)
    await expect(listCachedCultivarDetails()).resolves.toEqual([fresh])
  })

  it('evicts the cached record when the server has none', async () => {
    await cacheCultivarDetails(stale)
    getByIDMock.mockResolvedValue({ ...base, details: null })

    await expect(CultivarsRepository.refreshDetails('c1')).resolves.toBeNull()
    await expect(listCachedCultivarDetails()).resolves.toEqual([])
  })

  it('leaves the cache alone when the request fails', async () => {
    await cacheCultivarDetails(stale)
    getByIDMock.mockRejectedValue(new Error('offline'))

    await expect(CultivarsRepository.refreshDetails('c1')).rejects.toThrow('offline')
    await expect(listCachedCultivarDetails()).resolves.toEqual([stale])
  })
})
