import { beforeEach, describe, expect, it } from 'vitest'
import { clearLocalHistory } from '@/features/history/storage/historyStorage'
import type { NegotiationPayload } from '../types'
import {
    NEGOTIATION_QUEUE_MAX_AGE_MS,
    enqueueNegotiation,
    getQueuedNegotiations,
    pruneQueuedNegotiations,
    removeQueuedNegotiation,
} from './negotiationQueue'

const DAY = 86_400_000

function payload(id: string): NegotiationPayload {
    return {
        id,
        kind: 'calculation',
        format: 'pdf',
        delivery: 'shared',
        currency: 'BRL',
        client_name: 'Ana',
        farm_name: '',
        delivered_at: '2026-10-19T14:30:00.000Z',
        items: [],
    }
}

async function clearQueue() {
    for (const item of await getQueuedNegotiations()) await removeQueuedNegotiation(item.id)
}

describe('negotiation queue', () => {
    beforeEach(clearQueue)

    it('round-trips an item stamped with the brand that queued it', async () => {
        const now = new Date('2026-10-19T14:31:00.000Z')
        await enqueueNegotiation(payload('n-1'), 'brand-a', now)

        expect(await getQueuedNegotiations()).toEqual([
            { id: 'n-1', queuedAt: now.toISOString(), sessionBrandId: 'brand-a', payload: payload('n-1') },
        ])

        await removeQueuedNegotiation('n-1')
        expect(await getQueuedNegotiations()).toEqual([])
    })

    it('keeps the payload id as the key, so queuing the same send twice leaves one item', async () => {
        await enqueueNegotiation(payload('n-1'), 'brand-a')
        await enqueueNegotiation(payload('n-1'), 'brand-a')

        expect(await getQueuedNegotiations()).toHaveLength(1)
    })

    it('prunes what is older than 30 days and keeps the rest', async () => {
        const now = new Date('2026-10-19T12:00:00.000Z')
        await enqueueNegotiation(payload('old'), 'brand-a', new Date(now.getTime() - 31 * DAY))
        await enqueueNegotiation(payload('edge'), 'brand-a', new Date(now.getTime() - NEGOTIATION_QUEUE_MAX_AGE_MS + 1000))
        await enqueueNegotiation(payload('new'), 'brand-b', new Date(now.getTime() - DAY))

        await pruneQueuedNegotiations(now)

        expect((await getQueuedNegotiations()).map((item) => item.id).sort()).toEqual(['edge', 'new'])
    })

    it('survives clearLocalHistory, which runs on sign-out', async () => {
        await enqueueNegotiation(payload('n-1'), 'brand-a')

        await clearLocalHistory()

        expect((await getQueuedNegotiations()).map((item) => item.id)).toEqual(['n-1'])
    })

    it('lives in a database of its own, so no existing database changes version', async () => {
        await enqueueNegotiation(payload('n-1'), 'brand-a')

        const names = (await indexedDB.databases()).map((db) => db.name)
        expect(names).toContain(`${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}_outbox`)
    })
})

declare const __APP_NAME__: string
