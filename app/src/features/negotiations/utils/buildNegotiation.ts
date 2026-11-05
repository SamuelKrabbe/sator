import type { Language } from '@/i18n'
import { parseCalculatedNumber, parseNumber } from '@/utils/numbers'
import type {
  BuildNegotiationInput,
  NegotiationCurrency,
  NegotiationEntryInput,
  NegotiationItemPayload,
  NegotiationPayload,
} from '../types'

/** Espelha o que o app mostra: R$ em português, US$ nos demais. Nunca convertido. */
export function currencyFor(language: Language): NegotiationCurrency {
  return language === 'pt' ? 'BRL' : 'USD'
}

/** A entrada de comparação guarda a área como digitada; sem área utilizável vira "sem área". */
export function parseEntryArea(raw: string | undefined, language: Language): number | null {
  const area = parseNumber(raw ?? '', language)
  return Number.isFinite(area) && area > 0 ? area : null
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0
}

function buildItem(entry: NegotiationEntryInput, position: number, language: Language): NegotiationItemPayload {
  const { form, result, standardName } = entry
  const area = entry.areaHa !== null && entry.areaHa > 0 ? entry.areaHa : null
  return {
    position,
    cultivar_name: form.cultivarName,
    standard_ref: form.cultivarStandard,
    standard_name: standardName,
    plantation_method: form.plantationMethod,
    quantity_mode: form.quantityMode,
    area_ha: area,
    volume_kg: area === null ? 0 : finiteOrZero(area * parseNumber(form.weightPerHectare, language)),
    value: area === null ? 0 : finiteOrZero(area * parseCalculatedNumber(result.investmentPerHectare)),
    calculation: { form, result },
  }
}

export function buildNegotiation(input: BuildNegotiationInput, now: Date = new Date()): NegotiationPayload {
  const client = input.format === 'pdf' ? input.client : null
  return {
    id: crypto.randomUUID(),
    kind: input.kind,
    format: input.format,
    delivery: input.delivery,
    currency: currencyFor(input.language),
    client_name: client?.clientName.trim() ?? '',
    farm_name: client?.farmName.trim() ?? '',
    delivered_at: now.toISOString(),
    items: input.entries.map((entry, index) => buildItem(entry, index, input.language)),
  }
}
