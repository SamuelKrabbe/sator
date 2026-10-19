import { NEGOTIATION_STORE, openOutboxDb } from './outboxDb'
import type { NegotiationPayload, QueuedNegotiation } from '../types'

export const NEGOTIATION_QUEUE_MAX_AGE_MS = 30 * 86_400_000

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

// Not cleared on sign-out: a send queued under one brand must still reach that brand.
export async function enqueueNegotiation(
  payload: NegotiationPayload,
  sessionBrandId: string,
  now: Date = new Date(),
): Promise<void> {
  const db = await openOutboxDb()
  const item: QueuedNegotiation = { id: payload.id, queuedAt: now.toISOString(), sessionBrandId, payload }
  const tx = db.transaction(NEGOTIATION_STORE, 'readwrite')
  tx.objectStore(NEGOTIATION_STORE).put(item)
  return done(tx)
}

export async function getQueuedNegotiations(): Promise<QueuedNegotiation[]> {
  const db = await openOutboxDb()
  return new Promise((resolve, reject) => {
    const req = db.transaction(NEGOTIATION_STORE, 'readonly').objectStore(NEGOTIATION_STORE).getAll()
    req.onsuccess = () => resolve(req.result as QueuedNegotiation[])
    req.onerror = () => reject(req.error)
  })
}

export async function removeQueuedNegotiation(id: string): Promise<void> {
  const db = await openOutboxDb()
  const tx = db.transaction(NEGOTIATION_STORE, 'readwrite')
  tx.objectStore(NEGOTIATION_STORE).delete(id)
  return done(tx)
}

export async function pruneQueuedNegotiations(now: Date = new Date()): Promise<void> {
  const db = await openOutboxDb()
  const tx = db.transaction(NEGOTIATION_STORE, 'readwrite')
  const store = tx.objectStore(NEGOTIATION_STORE)
  const cutoff = now.getTime() - NEGOTIATION_QUEUE_MAX_AGE_MS
  const req = store.getAll()
  req.onsuccess = () => {
    for (const item of req.result as QueuedNegotiation[]) {
      // An unparseable stamp is treated as expired: nothing could ever age it out otherwise.
      if (!(Date.parse(item.queuedAt) >= cutoff)) store.delete(item.id)
    }
  }
  return done(tx)
}
