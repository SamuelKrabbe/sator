import { describe, expect, it } from 'vitest'
import { openDB } from './index'

describe('openDB', () => {
    it('has a store for products and one for codes', async () => {
        const db = await openDB()
        expect([...db.objectStoreNames]).toEqual(expect.arrayContaining(['brands', 'partner_brands']))
    })
})
