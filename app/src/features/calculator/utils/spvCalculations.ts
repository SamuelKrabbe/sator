import { parseNumber, parsePercentage } from '@/utils/numbers';
import type { FormState, Result } from '@/features/calculator';
import type { CultivarResponse, } from '@/features/cultivars';
import type { Language } from '@/i18n';
import type { StandardWithPms } from '@/features/standards';
import { formatInputNumber, requiredWeightPerHectare } from './formState';
import { validatePercentRange, validatePositive } from './validation';

export function getPMS(
  cultivar: CultivarResponse,
  form: FormState,
  standards: StandardWithPms[],
  language: Language
): number {
  if (form.cultivarStandard === '') return 0
  if (form.cultivarStandard === 'other') return parseNumber(form.customPMS ?? '', language)

  const standard = standards.find(s => s.id === form.cultivarStandard)
  const recorded = standard?.pms[cultivar.id]
  // No recorded value is not an error: the user types it, exactly as 'other' does.
  if (recorded === undefined) return parseNumber(form.customPMS ?? '', language)
  return recorded
}

// Editable for the explicit "Other" option or a standard with no recorded PMS.
// Computed from form and standards, so a cultivar change stays correct.
export function isCustomStandard(
  form: Pick<FormState, 'cultivarStandard'>,
  cultivar: CultivarResponse | undefined,
  standards: StandardWithPms[]
): boolean {
  if (form.cultivarStandard === '') return false
  if (form.cultivarStandard === 'other') return true

  const standard = standards.find(s => s.id === form.cultivarStandard)
  const recorded = cultivar ? standard?.pms[cultivar.id] : undefined
  return recorded === undefined
}

export interface RawResult {
  pureAndViableSeedsPerM2: number
  pureAndViableSeedsPerLinearM: number
  establishedPlantsPerM2: number
  establishedPlantsPerLinearM: number
  investmentPerHectare: number
  pms: number
}

// Shared with the comparison so the arithmetic exists once and nothing rounds
// before a view formats it. Callers pass the PMS: a snapshot carries no standards.
export function computeRawResults(form: FormState, pms: number, language: Language): RawResult {
  const viability = parsePercentage(form.viability, language)
  const germination = parsePercentage(form.germination, language)
  const purityPoint = parsePercentage(form.purityPoint, language)
  const weightPerHectare = parseNumber(form.weightPerHectare, language)
  const plantationLineSpacing = parseNumber(form.plantationLineSpacing, language) / 100
  const pricePerKg = parseNumber(form.pricePerKg, language)

  const pureSeedsPerGram = (1000 / pms) * purityPoint
  const pureAndViableSeedsPerGram = pureSeedsPerGram * viability
  const pureAndViableSeedsPerM2 =
    pureAndViableSeedsPerGram * weightPerHectare * 0.1
  const establishedPlantsPerM2 =
    pureAndViableSeedsPerM2 * germination
  const pureAndViableSeedsPerLinearM =
    (pureAndViableSeedsPerGram *
      weightPerHectare *
      plantationLineSpacing) /
    10
  const establishedPlantsPerLinearM =
    pureAndViableSeedsPerLinearM * germination
  const investmentPerHectare = pricePerKg * weightPerHectare

  return {
    pureAndViableSeedsPerM2,
    pureAndViableSeedsPerLinearM,
    establishedPlantsPerM2,
    establishedPlantsPerLinearM,
    investmentPerHectare,
    pms,
  }
}

export function calculateResults(
  form: FormState,
  cultivar: CultivarResponse,
  standards: StandardWithPms[],
  language: Language
): Result {
  const pms = getPMS(cultivar, form, standards, language)
  if (!pms) throw new Error('PMS inválido')

  const raw = computeRawResults(form, pms, language)

  return {
    pureAndViableSeedsPerM2: raw.pureAndViableSeedsPerM2.toString(),
    pureAndViableSeedsPerLinearM: raw.pureAndViableSeedsPerLinearM.toString(),
    establishedPlantsPerM2: raw.establishedPlantsPerM2.toString(),
    establishedPlantsPerLinearM: raw.establishedPlantsPerLinearM.toString(),
    // Money keeps its 2-decimal fix: the price input is already 2-decimal, and
    // a float artefact in a currency string is a bug report.
    investmentPerHectare: Number(raw.investmentPerHectare.toFixed(2)).toString(),
    pms: raw.pms.toString(),
  }
}

// In target mode the kg/ha is derived, so the forward calculation runs on a form carrying it.
// Null when the requirement cannot be computed.
export function resolveQuantity(
  form: FormState,
  cultivar: CultivarResponse,
  standards: StandardWithPms[],
  language: Language
): FormState | null {
  if (form.quantityMode !== 'target') return form;
  const weight = requiredWeightPerHectare(form, getPMS(cultivar, form, standards, language), language);
  return weight === null ? null : { ...form, weightPerHectare: formatInputNumber(weight, language) };
}

export function isFormValid(
  form: FormState | null,
  cultivar: CultivarResponse | undefined,
  standards: StandardWithPms[],
  language: Language
): boolean {
  if (!form) return false;

  const commonFieldsValid =
    !!form.cultivarName &&
    !!form.cultivarStandard &&
    !!form.plantationMethod &&
    !validatePercentRange(form.purityPoint, language) &&
    !validatePercentRange(form.viability, language) &&
    !validatePercentRange(form.germination, language) &&
    (form.quantityMode === 'target'
      ? !validatePositive(form.plantTarget, language)
      : !validatePositive(form.weightPerHectare, language)) &&
    !validatePositive(form.pricePerKg, language);

  if (!commonFieldsValid) return false;

  // Derived from form, cultivar and standards, not from customPMS's null-ness, which
  // only resynchronizes on a standard change.
  if (isCustomStandard(form, cultivar, standards) && !!validatePositive(form.customPMS ?? '', language)) {
    return false;
  }

  if (form.plantationMethod === 'inline') {
    return !validatePositive(form.plantationLineSpacing, language);
  }

  return true;
}
