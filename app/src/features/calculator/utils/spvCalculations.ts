import { parseNumber, parsePercentage } from '@/utils/numbers';
import type { FormState, Result } from '@/features/calculator';
import type { CultivarResponse, } from '@/features/cultivars';
import { validatePercentRange, validatePositive } from './validation';

export function getPMS(cultivar: CultivarResponse, form: FormState): number {
  switch (form.cultivarStandard) {
    case 'podium': return parseNumber(cultivar.pms_podium.toString())
    case 'golden': return parseNumber(cultivar.pms_golden.toString())
    case 'other': return parseNumber(form.customPMS ?? '')
    default: return 0
  }
}

export function calculateResults(
  form: FormState,
  cultivar: CultivarResponse
): Result {
  const pms = getPMS(cultivar, form)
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

export function isFormValid(form: FormState | null): boolean {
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

  if (form.cultivarStandard === 'other' && !!validatePositive(form.customPMS ?? '')) return false;

  if (form.plantationMethod === 'inline') {
    return !validatePositive(form.plantationLineSpacing);
  }

  return true;
}
