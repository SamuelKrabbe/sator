import type { ClientData, FormState, Result } from '@/features/calculator'
import type { Language } from '@/i18n'

export type NegotiationKind = 'calculation' | 'comparison'
export type NegotiationDelivery = 'shared' | 'downloaded'
export type NegotiationCurrency = 'BRL' | 'USD'

// Field names are the API's own: it rejects unknown fields.
export interface NegotiationItemPayload {
  position: number
  cultivar_name: string
  standard_ref: string
  standard_name: string
  plantation_method: string
  quantity_mode: string
  area_ha: number | null
  volume_kg: number
  value: number
  calculation: { form: FormState; result: Result }
}

export interface NegotiationPayload {
  id: string
  kind: NegotiationKind
  delivery: NegotiationDelivery
  currency: NegotiationCurrency
  client_name: string
  farm_name: string
  delivered_at: string
  items: NegotiationItemPayload[]
}

export interface NegotiationEntryInput {
  form: FormState
  result: Result
  standardName: string
  areaHa: number | null
}

export interface BuildNegotiationInput {
  kind: NegotiationKind
  delivery: NegotiationDelivery
  client: ClientData
  language: Language
  entries: readonly NegotiationEntryInput[]
}

export interface QueuedNegotiation {
  id: string
  queuedAt: string
  // Whose session the record was made under: it uploads only under that brand's.
  sessionBrandId: string
  payload: NegotiationPayload
}
