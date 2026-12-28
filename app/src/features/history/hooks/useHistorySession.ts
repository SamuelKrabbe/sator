import { useCallback, useRef } from 'react'
import { sameForm } from '@/features/calculator/utils/formState'
import type { FormState, Result } from '@/features/calculator/types/spvCalculator'
import { removeSession, writeSession } from '@/lib/sessionStore'
import { listHistory, putHistory } from '../storage/historyStorage'
import { isComparisonHistory, type CalculationHistoryEntry, type HistoryEntry } from '../types'
import { isOpen, planHistoryWrite } from '../utils/historySession'

// Sobrevive ao reload forçado do Android; o AuthProvider o limpa no logout junto com o resto.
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

/**
 * Uma "sessão" é uma sequência de Calcular sobre o mesmo cálculo, para não lotar a lista de
 * quase-duplicatas. Escritas em série: dois Calcular rápidos criariam duas entradas.
 */
export function useHistorySession(brandId: string | undefined) {
  const sessionId = useRef<string | null>(readSessionId())
  const queue = useRef<Promise<void>>(Promise.resolve())

  const setSession = useCallback((id: string | null) => {
    sessionId.current = id
    if (id) writeSession(SESSION_STORAGE_KEY, id)
    else removeSession(SESSION_STORAGE_KEY)
  }, [])

  // Uma escrita que falha nunca pode tirar o resultado da tela, então só avisa.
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

  // Enfileirado atrás das escritas pendentes, ou um Calcular ainda em andamento reabriria a sessão.
  const end = useCallback(() => {
    enqueue(async () => setSession(null))
  }, [enqueue, setSession])

  // Um PDF entregue é um fato sobre o que o cliente recebeu, então é registrado mesmo com a
  // sessão já encerrada.
  const freeze = useCallback((client: DeliveredClient, snapshot: HistorySnapshot | null) => {
    if (!brandId) return
    enqueue(async () => {
      const entries = await listHistory(brandId)
      const openEntries = entries.filter((entry) => !isComparisonHistory(entry)).filter(isOpen)
      // Adicionar à comparação encerra a sessão com o resultado à vista; sem casar pelo form,
      // o PDF dele viraria uma segunda linha do mesmo cálculo.
      const open = openEntries.find((entry) => entry.id === sessionId.current)
        ?? openEntries.find((entry) => snapshot !== null && sameForm(entry.form, snapshot.form))
      // O snapshot é o que o PDF imprimiu, então vence uma linha de sessão que pode estar defasada.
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
