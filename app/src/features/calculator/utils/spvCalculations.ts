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

// Whether the PMS field is user-editable for the current
// (cultivarStandard, cultivar) pair — the explicit "Other" option, or a real
// standard with no recorded PMS for the selected cultivar. Computed fresh
// from form/cultivar/standards every call (not read off form.customPMS's
// null-ness) so it stays correct across cultivar changes too, not just
// standard changes — see SPVCalculator.tsx's handleChange('cultivarName', ...),
// which (correctly) never touches customPMS itself.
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

export function calculateResults(
  form: FormState,
  cultivar: CultivarResponse,
  standards: StandardWithPms[]
): Result {
  const pms = getPMS(cultivar, form, standards)
  if (!pms) throw new Error('PMS inválido')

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
    pureAndViableSeedsPerM2: Math.round(pureAndViableSeedsPerM2).toString(),
    pureAndViableSeedsPerLinearM: Math.round(pureAndViableSeedsPerLinearM).toString(),
    establishedPlantsPerM2: Math.round(establishedPlantsPerM2).toString(),
    establishedPlantsPerLinearM: Math.round(establishedPlantsPerLinearM).toString(),
    investmentPerHectare: Number(investmentPerHectare.toFixed(2)).toString(),
    pms: pms.toString(),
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

  // Whether the PMS field requires a typed value is derived fresh from
  // (form, cultivar, standards) via isCustomStandard — not from
  // form.customPMS's null-ness, which is only ever synchronized on standard
  // changes (handleStandardChange) and goes stale the moment the cultivar
  // changes instead. See the "Fix round 1" note in task-11-report.md.
  if (isCustomStandard(form, cultivar, standards) && !!validatePositive(form.customPMS ?? '')) {
    return false;
  }

  if (form.plantationMethod === 'inline') {
    return !validatePositive(form.plantationLineSpacing);
  }

  return true;
}
