import { describe, expect, it } from 'vitest'
import type { FooterEntry } from '../types'
import { getAllFooterEntries, replaceFooterEntries } from './footerEntryStorage'

function entry(id: string, position: number): FooterEntry {
    return { id, position, partner_id: null, name: id, logo_image_id: `img-${id}`, logo_plate: 'light', website_url: null }
}

describe('entry storage', () => {
    it('replaces the whole list and reads it back in position order', async () => {
        await replaceFooterEntries([entry('old', 0)])
        await replaceFooterEntries([entry('second', 1), entry('first', 0)])
        expect((await getAllFooterEntries()).map((c) => c.id)).toEqual(['first', 'second'])
    })

    it('empties the store when the list comes back empty', async () => {
        await replaceFooterEntries([entry('gone', 0)])
        await replaceFooterEntries([])
        expect(await getAllFooterEntries()).toEqual([])
    })
})
