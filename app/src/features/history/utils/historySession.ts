import { sameForm } from '@/features/calculator/utils/formState'
import type { FormState } from '@/features/calculator/types/spvCalculator'
import type { HistoryEntry } from '../types'

export type HistoryWritePlan =
  | { kind: 'move'; id: string }
  | { kind: 'update'; id: string }
  | { kind: 'create' }

// Frozen entries record what a client received and pinned ones what the seller chose to
// keep, so neither is ever rewritten by a later Calculate.
export const isOpen = (entry: HistoryEntry) => !entry.frozenAt && !entry.pinned

export function planHistoryWrite(entries: HistoryEntry[], sessionId: string | null, form: FormState): HistoryWritePlan {
  const equal = entries.find((entry) => isOpen(entry) && sameForm(entry.form, form))
  if (equal) return { kind: 'move', id: equal.id }

  const session = sessionId ? entries.find((entry) => entry.id === sessionId) : undefined
  if (session && isOpen(session)) return { kind: 'update', id: session.id }

  return { kind: 'create' }
}
