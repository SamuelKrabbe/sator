import { normalizeForm } from '@/features/calculator/utils/formState'
import type { HistoryEntry } from '../types'
import { notifyHistoryChanged } from './historyEvents'
import { CLIENTS_STORE, HISTORY_STORE, RETENTION_MS, openLocalDb, requestResult, transactionDone } from './localDb'

export { RETENTION_MS }
export const HISTORY_MAX = 30
export const HISTORY_PINNED_MAX = 10

// Pruned inside the read, in the one readwrite transaction, so a hidden row can never
// come back and another brand's rows are gone the first time anyone else looks.
export async function listHistory(sessionBrandId: string, now: number = Date.now()): Promise<HistoryEntry[]> {
  const db = await openLocalDb()
  const tx = db.transaction(HISTORY_STORE, 'readwrite')
  const store = tx.objectStore(HISTORY_STORE)
  const rows = (await requestResult(store.getAll())) as HistoryEntry[]

  const mine = rows.filter((row) => row.sessionBrandId === sessionBrandId)
  const foreign = rows.filter((row) => row.sessionBrandId !== sessionBrandId)
  // A pin is the user's own decision to keep a record, so it is exempt from both limits.
  const pinned = mine.filter((row) => row.pinned)
  const recent = mine
    .filter((row) => !row.pinned && row.at >= now - RETENTION_MS)
    .sort((a, b) => b.at - a.at)
  const kept = recent.slice(0, HISTORY_MAX)

  const keptIds = new Set([...pinned, ...kept].map((row) => row.id))
  for (const row of [...foreign, ...mine]) {
    if (!keptIds.has(row.id)) store.delete(row.id)
  }
  await transactionDone(tx)

  return [...pinned, ...kept]
    .sort((a, b) => b.at - a.at)
    .map((row) => ({ ...row, form: normalizeForm(row.form) }))
}

export async function putHistory(entry: HistoryEntry): Promise<void> {
  const db = await openLocalDb()
  const tx = db.transaction(HISTORY_STORE, 'readwrite')
  tx.objectStore(HISTORY_STORE).put(entry)
  await transactionDone(tx)
  notifyHistoryChanged()
}

export async function deleteHistory(id: string): Promise<void> {
  const db = await openLocalDb()
  const tx = db.transaction(HISTORY_STORE, 'readwrite')
  tx.objectStore(HISTORY_STORE).delete(id)
  await transactionDone(tx)
  notifyHistoryChanged()
}

export async function clearLocalHistory(): Promise<void> {
  const db = await openLocalDb()
  const tx = db.transaction([HISTORY_STORE, CLIENTS_STORE], 'readwrite')
  tx.objectStore(HISTORY_STORE).clear()
  tx.objectStore(CLIENTS_STORE).clear()
  await transactionDone(tx)
  notifyHistoryChanged()
}
