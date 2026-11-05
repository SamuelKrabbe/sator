import type { ClientData, FormState, Result } from '@/features/calculator'
import type { Language } from '@/i18n'

export type NegotiationKind = 'calculation' | 'comparison'
export type NegotiationFormat = 'pdf' | 'summary'
export type NegotiationDelivery = 'shared' | 'downloaded' | 'copied'
export type NegotiationCurrency = 'BRL' | 'USD'

/** Os nomes dos campos são os da API, que rejeita campos desconhecidos. */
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
  format: NegotiationFormat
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

/** Um texto de resumo não nomeia cliente; só o PDF é emitido para um. */
export type RecordNegotiationInput = {
  kind: NegotiationKind
  entries: readonly NegotiationEntryInput[]
} & (
  | { format: 'pdf'; delivery: 'shared' | 'downloaded'; client: ClientData }
  | { format: 'summary'; delivery: 'shared' | 'copied' }
)

export type BuildNegotiationInput = RecordNegotiationInput & { language: Language }

export interface QueuedNegotiation {
  id: string
  queuedAt: string
  /** Sessão sob a qual o registro foi feito: só sobe sob a sessão dessa marca. */
  sessionBrandId: string
  payload: NegotiationPayload
}
