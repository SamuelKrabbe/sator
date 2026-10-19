import { normalizeForm } from '@/features/calculator/utils/formState'
import { isComparisonHistory, type HistoryEntry } from '../types'
import { notifyHistoryChanged } from './historyEvents'
import { CLIENTS_STORE, HISTORY_STORE, RETENTION_MS, openLocalDb, requestResult, transactionDone } from './localDb'

export { RETENTION_MS }
export const HISTORY_MAX = 30
export const HISTORY_PINNED_MAX = 10

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

// What the comparison page and the PDF read straight through, so a row missing any of it is
// unreadable rather than half-shown.
function isReadable(row: HistoryEntry): boolean {
  if (!isComparisonHistory(row)) return true
  const { entries } = row as { entries?: unknown }
  return Array.isArray(entries) && entries.length === 2 && entries.every((side) => isObject(side) && isObject(side.form) && isObject(side.result))
}

// Pruned inside the read, in the one readwrite transaction, so a hidden row can never
// come back and another brand's rows are gone the first time anyone else looks.
export async function listHistory(sessionBrandId: string, now: number = Date.now()): Promise<HistoryEntry[]> {
  const db = await openLocalDb()
  const tx = db.transaction(HISTORY_STORE, 'readwrite')
  const store = tx.objectStore(HISTORY_STORE)
  const rows = (await requestResult(store.getAll())) as HistoryEntry[]

  const readable = rows.filter(isReadable)
  const unreadable = rows.filter((row) => !isReadable(row))
  const mine = readable.filter((row) => row.sessionBrandId === sessionBrandId)
  const foreign = readable.filter((row) => row.sessionBrandId !== sessionBrandId)
  // A pin is the user's own decision to keep a record, so it is exempt from both limits.
  const pinned = mine.filter((row) => row.pinned)
  const recent = mine
    .filter((row) => !row.pinned && row.at >= now - RETENTION_MS)
    .sort((a, b) => b.at - a.at)
  const kept = recent.slice(0, HISTORY_MAX)

  const keptIds = new Set([...pinned, ...kept].map((row) => row.id))
  for (const row of [...unreadable, ...foreign, ...mine]) {
    if (!keptIds.has(row.id)) store.delete(row.id)
  }
  await transactionDone(tx)

  return [...pinned, ...kept]
    .sort((a, b) => b.at - a.at)
    .map((row): HistoryEntry =>
      isComparisonHistory(row)
        ? { ...row, entries: row.entries.map((side) => ({ ...side, form: normalizeForm(side.form) })) as typeof row.entries }
        : { ...row, form: normalizeForm(row.form) },
    )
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
