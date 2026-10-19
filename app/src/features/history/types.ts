import type { ComparisonEntry } from '@/features/calculator/types/comparison'
import type { FormState, Result } from '@/features/calculator/types/spvCalculator'

interface HistoryEntryBase {
  id: string
  sessionBrandId: string
  at: number
  // Set when a PDF was delivered: the entry is then a record of what a client received.
  frozenAt?: number
  clientName?: string
  farmName?: string
  pinned?: boolean
}

// Rows written before comparisons were recorded carry no kind.
export interface CalculationHistoryEntry extends HistoryEntryBase {
  kind?: 'calculation'
  cultivarName: string
  standardName: string
  form: FormState
  result: Result
  areaHa?: string
}

// Only ever written on delivery, so it is always frozen.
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
