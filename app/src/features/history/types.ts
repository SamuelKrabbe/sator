import type { ComparisonEntry } from '@/features/calculator/types/comparison'
import type { FormState, Result } from '@/features/calculator/types/spvCalculator'

interface HistoryEntryBase {
  id: string
  sessionBrandId: string
  at: number
  // Definido quando um PDF foi entregue: a entrada vira registro do que o cliente recebeu.
  frozenAt?: number
  clientName?: string
  farmName?: string
  pinned?: boolean
}

/** Linhas gravadas antes de as comparações serem registradas não têm kind. */
export interface CalculationHistoryEntry extends HistoryEntryBase {
  kind?: 'calculation'
  cultivarName: string
  standardName: string
  form: FormState
  result: Result
  areaHa?: string
}

/** Só é gravada na entrega, então está sempre congelada. */
export interface ComparisonHistoryEntry extends HistoryEntryBase {
  kind: 'comparison'
  frozenAt: number
  entries: [ComparisonEntry, ComparisonEntry]
}

export type HistoryEntry = CalculationHistoryEntry | ComparisonHistoryEntry

export const isComparisonHistory = (entry: HistoryEntry): entry is ComparisonHistoryEntry => entry.kind === 'comparison'

export interface ClientSuggestion {
  id: string
  sessionBrandId: string
  clientName: string
  farmName: string
  lastUsed: number
}
