import { beforeEach, describe, expect, it } from 'vitest'
import { openDB } from '@/lib/db'
import type { CultivarDetailsResponse, CultivarResponse } from '../types'
import { replaceCultivarCache } from './cultivarCache'
import { deleteAllCultivars, getAllCultivars, saveCultivars } from './cultivarStorage'
import {
    deleteAllCultivarDetails,
    getAllCultivarDetails,
    saveCultivarDetails,
} from './cultivarDetailsStorage'

const marandu = { id: 'c1', name: 'Marandu' } as CultivarResponse
const zuri = { id: 'c2', name: 'BRS Zuri' } as CultivarResponse
const maranduDetails = { id: 'd1', cultivar_id: 'c1' } as CultivarDetailsResponse
const zuriDetails = { id: 'd2', cultivar_id: 'c2' } as CultivarDetailsResponse

beforeEach(async () => {
    await deleteAllCultivars()
    await deleteAllCultivarDetails()
})

describe('replaceCultivarCache', () => {
    it('swaps both stores at once', async () => {
        await saveCultivars([marandu])
        await saveCultivarDetails(maranduDetails)

        await replaceCultivarCache([zuri], [zuriDetails])

        await expect(getAllCultivars()).resolves.toEqual([zuri])
        await expect(getAllCultivarDetails()).resolves.toEqual([zuriDetails])
    })

    // The SSE sync cleared each store and wrote it back, leaving a window where a
    // concurrent read — the details effect, or a PDF about to be built — saw no
    // cultivars at all. openDB is pre-warmed so the reads below queue after the write.
    it('never exposes an empty store between the clear and the write', async () => {
        await saveCultivars([marandu])
        await saveCultivarDetails(maranduDetails)
        await openDB()

        const replace = replaceCultivarCache([zuri], [zuriDetails])
        const readCultivars = getAllCultivars()
        const readDetails = getAllCultivarDetails()

        await replace
        await expect(readCultivars).resolves.toEqual([zuri])
        await expect(readDetails).resolves.toEqual([zuriDetails])
    })

    it('empties both stores when the server returns nothing', async () => {
        await saveCultivars([marandu])
        await saveCultivarDetails(maranduDetails)

        await replaceCultivarCache([], [])

        await expect(getAllCultivars()).resolves.toEqual([])
        await expect(getAllCultivarDetails()).resolves.toEqual([])
    })
})
