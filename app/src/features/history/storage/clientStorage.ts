import { normalizeForSearch } from '@/utils/search'
import type { ClientSuggestion } from '../types'
import { notifyHistoryChanged } from './historyEvents'
import { CLIENTS_STORE, RETENTION_MS, openLocalDb, requestResult, transactionDone } from './localDb'

export { RETENTION_MS }
export const CLIENTS_MAX = 50

export function clientSuggestionId(clientName: string): string {
  return normalizeForSearch(clientName.trim())
}

export async function listClients(sessionBrandId: string, now: number = Date.now()): Promise<ClientSuggestion[]> {
  const db = await openLocalDb()
  const tx = db.transaction(CLIENTS_STORE, 'readwrite')
  const store = tx.objectStore(CLIENTS_STORE)
  const rows = (await requestResult(store.getAll())) as ClientSuggestion[]

  const kept = rows
    .filter((row) => row.sessionBrandId === sessionBrandId && row.lastUsed >= now - RETENTION_MS)
    .sort((a, b) => b.lastUsed - a.lastUsed)
    .slice(0, CLIENTS_MAX)
  const keptIds = new Set(kept.map((row) => row.id))
  for (const row of rows) {
    if (!keptIds.has(row.id)) store.delete(row.id)
  }
  await transactionDone(tx)
  return kept
}

export async function rememberClient(
  sessionBrandId: string,
  clientName: string,
  farmName: string,
  now: number = Date.now(),
): Promise<void> {
  const name = clientName.trim()
  if (!name) return
  const id = clientSuggestionId(name)

  const db = await openLocalDb()
  const tx = db.transaction(CLIENTS_STORE, 'readwrite')
  const store = tx.objectStore(CLIENTS_STORE)
  const held = (await requestResult(store.get(id))) as ClientSuggestion | undefined
  // A farm left blank this time does not erase the one learned before, but a row that
  // belongs to another brand teaches this one nothing.
  const previousFarm = held?.sessionBrandId === sessionBrandId ? held.farmName : ''
  store.put({
    id,
    sessionBrandId,
    clientName: name,
    farmName: farmName.trim() || previousFarm,
    lastUsed: now,
  } satisfies ClientSuggestion)
  await transactionDone(tx)
  notifyHistoryChanged()
}

export async function forgetClient(id: string): Promise<void> {
  const db = await openLocalDb()
  const tx = db.transaction(CLIENTS_STORE, 'readwrite')
  tx.objectStore(CLIENTS_STORE).delete(id)
  await transactionDone(tx)
  notifyHistoryChanged()
}
