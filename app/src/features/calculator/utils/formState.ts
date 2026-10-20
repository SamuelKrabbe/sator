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

// Snapshots cached by an older build lack the newer fields; a wrong-shaped value
// falls back too, since sessionStorage is not ours to trust.
export function normalizeForm(raw: Partial<FormState>): FormState {
  return {
    ...emptyForm,
    ...raw,
    quantityMode: raw.quantityMode === 'target' ? 'target' : 'weight',
    plantTarget: typeof raw.plantTarget === 'string' ? raw.plantTarget : '',
  }
}

const FORM_FIELDS = Object.keys(emptyForm) as (keyof FormState)[]

// A field missing from a snapshot reads as null, so an older record equals itself.
export function sameForm(a: FormState | undefined, b: FormState | undefined): boolean {
  return FORM_FIELDS.every((field) => (a?.[field] ?? null) === (b?.[field] ?? null))
}

// Every result is linear in kg/ha, so the requirement is the forward formula solved for it.
// Spacing is centimetres in the form and metres in the formula.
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
  // The epsilon keeps float noise (30.000000000000004) from costing a whole extra 0.1.
  return Math.ceil(raw * 10 - 1e-9) / 10
}

// No grouping separator: pt would read "1.234" back as 1234.
export function formatInputNumber(value: number, language: Language): string {
  const text = value.toFixed(1).replace(/\.0$/, '')
  return language === 'en' ? text : text.replace('.', ',')
}
