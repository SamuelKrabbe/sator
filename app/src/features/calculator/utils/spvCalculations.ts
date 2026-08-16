import { parseNumber, parsePercentage } from '@/utils/numbers';
import type { FormState, Result } from '@/features/calculator';
import type { CultivarResponse, } from '@/features/cultivars';
import type { StandardWithPms } from '@/features/standards';
import { validatePercentRange, validatePositive } from './validation';

export function getPMS(
  cultivar: CultivarResponse,
  form: FormState,
  standards: StandardWithPms[]
): number {
  if (form.cultivarStandard === '') return 0
  if (form.cultivarStandard === 'other') return parseNumber(form.customPMS ?? '')

  const standard = standards.find(s => s.id === form.cultivarStandard)
  const recorded = standard?.pms[cultivar.id]
  // No recorded value is not an error: the user types it, exactly as 'other' does.
  if (recorded === undefined) return parseNumber(form.customPMS ?? '')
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
export function computeRawResults(form: FormState, pms: number): RawResult {
  const viability = parsePercentage(form.viability)
  const germination = parsePercentage(form.germination)
  const purityPoint = parsePercentage(form.purityPoint)
  const weightPerHectare = parseNumber(form.weightPerHectare)
  const plantationLineSpacing = parseNumber(form.plantationLineSpacing) / 100
  const pricePerKg = parseNumber(form.pricePerKg)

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
  standards: StandardWithPms[]
): Result {
  const pms = getPMS(cultivar, form, standards)
  if (!pms) throw new Error('PMS inválido')

  const raw = computeRawResults(form, pms)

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

export function isFormValid(
  form: FormState | null,
  cultivar: CultivarResponse | undefined,
  standards: StandardWithPms[]
): boolean {
  if (!form) return false;

  const commonFieldsValid =
    !!form.cultivarName &&
    !!form.cultivarStandard &&
    !!form.plantationMethod &&
    !validatePercentRange(form.purityPoint) &&
    !validatePercentRange(form.viability) &&
    !validatePercentRange(form.germination) &&
    !validatePositive(form.weightPerHectare) &&
    !validatePositive(form.pricePerKg);

  if (!commonFieldsValid) return false;

  // Derived from form, cultivar and standards, not from customPMS's null-ness, which
  // only resynchronizes on a standard change.
  if (isCustomStandard(form, cultivar, standards) && !!validatePositive(form.customPMS ?? '')) {
    return false;
  }

  if (form.plantationMethod === 'inline') {
    return !validatePositive(form.plantationLineSpacing);
  }

  return true;
}
