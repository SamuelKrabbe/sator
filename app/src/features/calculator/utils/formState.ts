import { parseNumber, parsePercentage } from '@/utils/numbers'
import type { Language } from '@/i18n'
import type { FormState } from '../types'
import { validatePercentRange, validatePositive } from './validation'

export const emptyForm: FormState = {
  cultivarName: '',
  cultivarStandard: '',
  customPMS: null,
  plantationMethod: '',
  plantationLineSpacing: '',
  purityPoint: '',
  viability: '',
  germination: '',
  weightPerHectare: '',
  pricePerKg: '',
  quantityMode: 'weight',
  plantTarget: '',
}

/**
 * Snapshots guardados por um build antigo não têm os campos novos; um valor de formato
 * errado também cai no fallback, pois o sessionStorage não é confiável.
 */
export function normalizeForm(raw: Partial<FormState>): FormState {
  return {
    ...emptyForm,
    ...raw,
    quantityMode: raw.quantityMode === 'target' ? 'target' : 'weight',
    plantTarget: typeof raw.plantTarget === 'string' ? raw.plantTarget : '',
  }
}

const FORM_FIELDS = Object.keys(emptyForm) as (keyof FormState)[]

/** Um campo ausente no snapshot lê como null, então um registro antigo é igual a si mesmo. */
export function sameForm(a: FormState | undefined, b: FormState | undefined): boolean {
  return FORM_FIELDS.every((field) => (a?.[field] ?? null) === (b?.[field] ?? null))
}

/**
 * Todo resultado é linear em kg/ha, então a exigência é a fórmula direta resolvida para ele.
 * O espaçamento está em centímetros no form e em metros na fórmula.
 */
export function requiredWeightPerHectare(form: FormState, pms: number, language: Language): number | null {
  if (!Number.isFinite(pms) || pms <= 0) return null
  if (
    validatePercentRange(form.purityPoint, language) ||
    validatePercentRange(form.viability, language) ||
    validatePercentRange(form.germination, language) ||
    validatePositive(form.plantTarget, language)
  ) return null

  const target = parseNumber(form.plantTarget, language)
  const seedsPerGram = (1000 / pms) * parsePercentage(form.purityPoint, language) * parsePercentage(form.viability, language)
  const germination = parsePercentage(form.germination, language)

  let spacingMetres = 1
  if (form.plantationMethod === 'inline') {
    if (validatePositive(form.plantationLineSpacing, language)) return null
    spacingMetres = parseNumber(form.plantationLineSpacing, language) / 100
  }

  const raw = (target * 10) / (seedsPerGram * spacingMetres * germination)
  if (!Number.isFinite(raw) || raw <= 0) return null
  // O epsilon impede que ruído de float (30.000000000000004) custe um 0,1 inteiro a mais.
  return Math.ceil(raw * 10 - 1e-9) / 10
}

/** Sem separador de milhar: em pt, "1.234" seria lido de volta como 1234. */
export function formatInputNumber(value: number, language: Language): string {
  const text = value.toFixed(1).replace(/\.0$/, '')
  return language === 'en' ? text : text.replace('.', ',')
}
