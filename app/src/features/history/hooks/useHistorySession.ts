import { useCallback, useRef } from 'react'
import type { FormState, Result } from '@/features/calculator/types/spvCalculator'
import { removeSession, writeSession } from '@/lib/sessionStore'
import { listHistory, putHistory } from '../storage/historyStorage'
import { isComparisonHistory, type CalculationHistoryEntry, type HistoryEntry } from '../types'
import { isOpen, planHistoryWrite } from '../utils/historySession'

// Survives Android's forced reload; AuthProvider clears it on sign-out with the rest.
const SESSION_STORAGE_KEY = 'spv-calculator-history-session'

export interface HistorySnapshot {
  cultivarName: string
  standardName: string
  form: FormState
  result: Result
  areaHa?: string
}

export interface DeliveredClient {
  clientName: string
  farmName: string
}

function readSessionId(): string | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    return typeof parsed === 'string' ? parsed : null
  } catch {
    return null
  }
}

const calculationOf = (entry: HistoryEntry | undefined) => (entry && !isComparisonHistory(entry) ? entry : undefined)

const withOptional = (value: string | undefined) => (value ? value : undefined)

// A "session" is one run of Calculates that edit the same calculation, so a seller
// nudging the price does not bury the list in near-duplicates. Writes run one after
// another: two quick Calculates would otherwise both see no entry and both create one.
export function useHistorySession(brandId: string | undefined) {
  const sessionId = useRef<string | null>(readSessionId())
  const queue = useRef<Promise<void>>(Promise.resolve())

  const setSession = useCallback((id: string | null) => {
    sessionId.current = id
    if (id) writeSession(SESSION_STORAGE_KEY, id)
    else removeSession(SESSION_STORAGE_KEY)
  }, [])

  // A failed write must never take the result off the screen, so it only warns.
  const enqueue = useCallback((task: () => Promise<void>) => {
    queue.current = queue.current.then(task).catch((error: unknown) => {
      console.warn('[history] could not save the calculation', error)
    })
  }, [])

  const record = useCallback((snapshot: HistorySnapshot) => {
    if (!brandId) return
    enqueue(async () => {
      const entries = await listHistory(brandId)
      const plan = planHistoryWrite(entries, sessionId.current, snapshot.form)
      const existing = plan.kind === 'create' ? undefined : calculationOf(entries.find((entry) => entry.id === plan.id))
      const entry: CalculationHistoryEntry = {
        ...existing,
        id: existing?.id ?? crypto.randomUUID(),
        sessionBrandId: brandId,
        at: Date.now(),
        cultivarName: snapshot.cultivarName,
        standardName: snapshot.standardName,
        form: snapshot.form,
        result: snapshot.result,
        areaHa: withOptional(snapshot.areaHa),
      }
      await putHistory(entry)
      setSession(entry.id)
    })
  }, [brandId, enqueue, setSession])

  const patchArea = useCallback((areaHa: string) => {
    if (!brandId) return
    enqueue(async () => {
      if (!sessionId.current) return
      const entries = await listHistory(brandId)
      const entry = calculationOf(entries.find((candidate) => candidate.id === sessionId.current))
      if (!entry || !isOpen(entry) || entry.areaHa === withOptional(areaHa)) return
      await putHistory({ ...entry, areaHa: withOptional(areaHa) })
    })
  }, [brandId, enqueue])

  // Ordered behind pending writes, or a Calculate still in flight would reopen the session.
  const end = useCallback(() => {
    enqueue(async () => setSession(null))
  }, [enqueue, setSession])

  // A delivered PDF is a fact about what a client received; the snapshot only matters when
  // the session was already ended (a restored entry), so the delivery is still recorded.
  const freeze = useCallback((client: DeliveredClient, snapshot: HistorySnapshot | null) => {
    if (!brandId) return
    enqueue(async () => {
      const entries = await listHistory(brandId)
      const open = entries
        .filter((entry) => !isComparisonHistory(entry))
        .find((entry) => entry.id === sessionId.current && isOpen(entry))
      // The snapshot is what the PDF printed, so it wins over a session row that may lag it.
      const base: CalculationHistoryEntry | null = snapshot
        ? {
            ...(open ?? { id: crypto.randomUUID(), sessionBrandId: brandId, at: Date.now() }),
            cultivarName: snapshot.cultivarName,
            standardName: snapshot.standardName,
            form: snapshot.form,
            result: snapshot.result,
            areaHa: withOptional(snapshot.areaHa),
          }
        : open ?? null
      setSession(null)
      if (!base) return
      const now = Date.now()
      await putHistory({
        ...base,
        at: now,
        frozenAt: now,
        clientName: withOptional(client.clientName.trim()),
        farmName: withOptional(client.farmName.trim()),
      })
    })
  }, [brandId, enqueue, setSession])

  return { record, patchArea, end, freeze }
}
