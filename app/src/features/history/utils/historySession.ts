import { sameForm } from '@/features/calculator/utils/formState'
import type { FormState } from '@/features/calculator/types/spvCalculator'
import { isComparisonHistory, type CalculationHistoryEntry, type HistoryEntry } from '../types'

export type HistoryWritePlan =
  | { kind: 'move'; id: string }
  | { kind: 'update'; id: string }
  | { kind: 'create' }

/**
 * Entradas congeladas registram o que um cliente recebeu, e as fixadas o que o vendedor quis
 * guardar, então nenhuma é reescrita por um Calcular posterior.
 */
export const isOpen = (entry: CalculationHistoryEntry) => !entry.frozenAt && !entry.pinned

export function planHistoryWrite(all: HistoryEntry[], sessionId: string | null, form: FormState): HistoryWritePlan {
  const entries = all.filter((entry) => !isComparisonHistory(entry))
  const equal = entries.find((entry) => isOpen(entry) && sameForm(entry.form, form))
  if (equal) return { kind: 'move', id: equal.id }

  const session = sessionId ? entries.find((entry) => entry.id === sessionId) : undefined
  if (session && isOpen(session)) return { kind: 'update', id: session.id }

  return { kind: 'create' }
}
