import type { FormState, Result } from '@/features/calculator/types/spvCalculator'

export interface HistoryEntry {
  id: string
  sessionBrandId: string
  at: number
  cultivarName: string
  standardName: string
  form: FormState
  result: Result
  areaHa?: string
  // Set when a PDF was delivered: the entry is then a record of what a client received.
  frozenAt?: number
  clientName?: string
  farmName?: string
  pinned?: boolean
}

export interface ClientSuggestion {
  id: string
  sessionBrandId: string
  clientName: string
  farmName: string
  lastUsed: number
}
