import { parseNumber, parsePercentage } from '@/utils/numbers'
import { toLocaleFormat } from '@/utils/formatting'
import type { ComparisonEntry } from '@/features/calculator'
import type { DictKey } from '@/i18n'
import { computeRawResults } from './spvCalculations'

export interface TraceStep {
  labelKey: DictKey
  /** One plain sentence: what this step means in the field, not what it multiplies. */
  helpKey: DictKey
  /** The formula with this entry's own numbers already substituted. */
  expression: string
  value: string
}

export interface EntryTrace {
  entryId: string
  /** What the user typed, restated so the derivation can be checked against it. */
  inputs: { labelKey: DictKey; value: string }[]
  steps: TraceStep[]
}

// A client re-doing the arithmetic on paper needs the operands, not a rounded
// display value — three decimals is where a hand check still matches.
const num = (value: number, locale: string, max = 3) =>
  Number.isFinite(value) ? toLocaleFormat(value, locale, 0, max) : '-'

export function buildCalculationTrace(entry: ComparisonEntry, locale: string): EntryTrace {
  const form = entry.form
  const pms = parseNumber(entry.result?.pms ?? '')
  const raw = computeRawResults(form, pms)

  const purity = parsePercentage(form.purityPoint)
  const viability = parsePercentage(form.viability)
  const germination = parsePercentage(form.germination)
  const weightPerHectare = parseNumber(form.weightPerHectare)
  const pricePerKg = parseNumber(form.pricePerKg)
  const spacingM = parseNumber(form.plantationLineSpacing) / 100
  const isInline = form.plantationMethod === 'inline'

  const pureSeedsPerGram = (1000 / pms) * purity
  const pvsPerGram = pureSeedsPerGram * viability
  const plantsPerHectare = raw.establishedPlantsPerM2 * 10000

  const inputs: { labelKey: DictKey; value: string }[] = [
    { labelKey: 'calculator.pmsLabel', value: `${num(pms, locale)} g` },
    { labelKey: 'calculator.purityLabel', value: `${num(purity * 100, locale, 2)} %` },
    { labelKey: 'calculator.viabilityLabel', value: `${num(viability * 100, locale, 2)} %` },
    { labelKey: 'calculator.germinationLabel', value: `${num(germination * 100, locale, 2)} %` },
    { labelKey: 'calculator.weightPerHectareLabel', value: `${num(weightPerHectare, locale)} kg/ha` },
    // Not calculator.pricePerKgLabel: that key wants a currency symbol param the
    // trace has no reason to thread through.
    { labelKey: 'trace.pricePerKg', value: num(pricePerKg, locale, 2) },
  ]
  if (isInline) {
    inputs.push({
      labelKey: 'calculator.lineSpacingLabel',
      value: `${num(parseNumber(form.plantationLineSpacing), locale)} cm`,
    })
  }

  const steps: TraceStep[] = [
    {
      labelKey: 'trace.pureSeedsPerGram',
      helpKey: 'trace.pureSeedsPerGramHelp',
      expression: `(1000 ÷ ${num(pms, locale)}) × ${num(purity, locale, 4)}`,
      value: num(pureSeedsPerGram, locale, 1),
    },
    {
      labelKey: 'trace.pvsPerGram',
      helpKey: 'trace.pvsPerGramHelp',
      expression: `${num(pureSeedsPerGram, locale, 1)} × ${num(viability, locale, 4)}`,
      value: num(pvsPerGram, locale, 1),
    },
    {
      labelKey: 'trace.pvsPerM2',
      helpKey: 'trace.pvsPerM2Help',
      expression: `${num(pvsPerGram, locale, 1)} × ${num(weightPerHectare, locale)} × ${num(0.1, locale, 1)}`,
      value: num(raw.pureAndViableSeedsPerM2, locale, 1),
    },
    {
      labelKey: 'trace.plantsPerM2',
      helpKey: 'trace.plantsPerM2Help',
      expression: `${num(raw.pureAndViableSeedsPerM2, locale, 1)} × ${num(germination, locale, 4)}`,
      value: num(raw.establishedPlantsPerM2, locale, 1),
    },
  ]

  if (isInline) {
    steps.push(
      {
        labelKey: 'trace.pvsPerLinearM',
        helpKey: 'trace.pvsPerLinearMHelp',
        expression: `(${num(pvsPerGram, locale, 1)} × ${num(weightPerHectare, locale)} × ${num(spacingM, locale, 2)}) ÷ 10`,
        value: num(raw.pureAndViableSeedsPerLinearM, locale, 1),
      },
      {
        labelKey: 'trace.plantsPerLinearM',
        helpKey: 'trace.plantsPerLinearMHelp',
        expression: `${num(raw.pureAndViableSeedsPerLinearM, locale, 1)} × ${num(germination, locale, 4)}`,
        value: num(raw.establishedPlantsPerLinearM, locale, 1),
      },
    )
  }

  steps.push(
    {
      labelKey: 'trace.plantsPerHectare',
      helpKey: 'trace.plantsPerHectareHelp',
      expression: `${num(raw.establishedPlantsPerM2, locale, 1)} × ${num(10000, locale, 0)}`,
      value: num(plantsPerHectare, locale, 0),
    },
    {
      labelKey: 'trace.investmentPerHectare',
      helpKey: 'trace.investmentPerHectareHelp',
      expression: `${num(pricePerKg, locale, 2)} × ${num(weightPerHectare, locale)}`,
      value: num(raw.investmentPerHectare, locale, 2),
    },
    {
      labelKey: 'trace.costPerThousandPlants',
      helpKey: 'trace.costPerThousandPlantsHelp',
      expression: `${num(raw.investmentPerHectare, locale, 2)} ÷ (${num(plantsPerHectare, locale, 0)} ÷ ${num(1000, locale, 0)})`,
      value: num(raw.investmentPerHectare / (plantsPerHectare / 1000), locale, 2),
    },
    {
      labelKey: 'trace.efficiencyIndex',
      helpKey: 'trace.efficiencyIndexHelp',
      expression: `${num(plantsPerHectare, locale, 0)} ÷ ${num(raw.investmentPerHectare, locale, 2)}`,
      value: num(plantsPerHectare / raw.investmentPerHectare, locale, 1),
    },
  )

  return { entryId: entry.id, inputs, steps }
}
