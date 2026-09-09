import { beforeEach, describe, expect, it } from 'vitest'
import { openDB } from '@/lib/db'
import type { CultivarDetailsResponse, CultivarResponse } from '../types'
import { replaceCultivarCache } from './cultivarCache'
import { deleteCachedCultivars, listCachedCultivars, cacheCultivars } from './cultivarStorage'
import {
    deleteCachedCultivarDetails,
    listCachedCultivarDetails,
    cacheCultivarDetails,
} from './cultivarDetailsStorage'

const marandu = { id: 'c1', name: 'Marandu' } as CultivarResponse
const zuri = { id: 'c2', name: 'BRS Zuri' } as CultivarResponse
const maranduDetails = { id: 'd1', cultivar_id: 'c1' } as CultivarDetailsResponse
const zuriDetails = { id: 'd2', cultivar_id: 'c2' } as CultivarDetailsResponse

beforeEach(async () => {
    await deleteCachedCultivars()
    await deleteCachedCultivarDetails()
})

describe('replaceCultivarCache', () => {
    it('swaps both stores at once', async () => {
        await cacheCultivars([marandu])
        await cacheCultivarDetails(maranduDetails)

        await replaceCultivarCache([zuri], [zuriDetails])

        await expect(listCachedCultivars()).resolves.toEqual([zuri])
        await expect(listCachedCultivarDetails()).resolves.toEqual([zuriDetails])
    })

    // The SSE sync cleared each store and wrote it back, leaving a window where a
    // concurrent read — the details effect, or a PDF about to be built — saw no
    // cultivars at all. openDB is pre-warmed so the reads below queue after the write.
    it('never exposes an empty store between the clear and the write', async () => {
        await cacheCultivars([marandu])
        await cacheCultivarDetails(maranduDetails)
        await openDB()

        const replace = replaceCultivarCache([zuri], [zuriDetails])
        const readCultivars = listCachedCultivars()
        const readDetails = listCachedCultivarDetails()

        await replace
        await expect(readCultivars).resolves.toEqual([zuri])
        await expect(readDetails).resolves.toEqual([zuriDetails])
    })

    it('empties both stores when the server returns nothing', async () => {
        await cacheCultivars([marandu])
        await cacheCultivarDetails(maranduDetails)

        await replaceCultivarCache([], [])

        await expect(listCachedCultivars()).resolves.toEqual([])
        await expect(listCachedCultivarDetails()).resolves.toEqual([])
    })
})
