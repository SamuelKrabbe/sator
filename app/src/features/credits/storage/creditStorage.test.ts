import { describe, expect, it } from 'vitest'
import type { Credit } from '../types'
import { getAllCredits, replaceCredits } from './creditStorage'

function credit(id: string, position: number): Credit {
    return { id, position, partner_id: null, name: id, logo_image_id: `img-${id}`, logo_plate: 'light', website_url: null }
}

describe('credit storage', () => {
    it('replaces the whole list and reads it back in position order', async () => {
        await replaceCredits([credit('old', 0)])
        await replaceCredits([credit('second', 1), credit('first', 0)])
        expect((await getAllCredits()).map((c) => c.id)).toEqual(['first', 'second'])
    })

    it('empties the store when the list comes back empty', async () => {
        await replaceCredits([credit('gone', 0)])
        await replaceCredits([])
        expect(await getAllCredits()).toEqual([])
    })
})
