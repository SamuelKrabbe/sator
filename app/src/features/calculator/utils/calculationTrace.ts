import { parseCalculatedNumber, parseNumber, parsePercentage } from '@/utils/numbers'
import { toLocaleFormat } from '@/utils/formatting'
import type { ComparisonEntry } from '@/features/calculator'
import type { DictKey, Language } from '@/i18n'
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

// Money never trims to "1" beside a "0,96" in the same column.
const money = (value: number, locale: string) =>
  Number.isFinite(value) ? toLocaleFormat(value, locale, 2, 2) : '-'

// Same reason, one decimal: the indicator card formats this ratio identically.
const ratio = (value: number, locale: string) =>
  Number.isFinite(value) ? toLocaleFormat(value, locale, 1, 1) : '-'

export function buildCalculationTrace(entry: ComparisonEntry, locale: string, language: Language): EntryTrace {
  const form = entry.form
  const pms = parseCalculatedNumber(entry.result?.pms)
  const raw = computeRawResults(form, pms, language)

  const purity = parsePercentage(form.purityPoint, language)
  const viability = parsePercentage(form.viability, language)
  const germination = parsePercentage(form.germination, language)
  const weightPerHectare = parseNumber(form.weightPerHectare, language)
  const pricePerKg = parseNumber(form.pricePerKg, language)
  const spacingM = parseNumber(form.plantationLineSpacing, language) / 100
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
    { labelKey: 'trace.pricePerKg', value: money(pricePerKg, locale) },
  ]
  if (isInline) {
    inputs.push({
      labelKey: 'calculator.lineSpacingLabel',
      value: `${num(parseNumber(form.plantationLineSpacing, language), locale)} cm`,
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
      // Four decimals, not the step's own one: ×10.000 only moves the comma, so
      // the printed line reproduces the printed total exactly. At one decimal a
      // client checking it on paper reads 24 × 10.000 and gets 240.000.
      expression: `${num(raw.establishedPlantsPerM2, locale, 4)} × ${num(10000, locale, 0)}`,
      value: num(plantsPerHectare, locale, 0),
    },
    {
      labelKey: 'trace.investmentPerHectare',
      helpKey: 'trace.investmentPerHectareHelp',
      expression: `${money(pricePerKg, locale)} × ${num(weightPerHectare, locale)}`,
      value: money(raw.investmentPerHectare, locale),
    },
    {
      labelKey: 'trace.costPerThousandPlants',
      helpKey: 'trace.costPerThousandPlantsHelp',
      // "Divide by the plants, then times a thousand" checks out in a client's
      // head; a ÷ (b ÷ c) does not.
      expression: `(${money(raw.investmentPerHectare, locale)} ÷ ${num(plantsPerHectare, locale, 0)}) × ${num(1000, locale, 0)}`,
      value: money(raw.investmentPerHectare / (plantsPerHectare / 1000), locale),
    },
    {
      labelKey: 'trace.efficiencyIndex',
      helpKey: 'trace.efficiencyIndexHelp',
      expression: `${num(plantsPerHectare, locale, 0)} ÷ ${money(raw.investmentPerHectare, locale)}`,
      value: ratio(plantsPerHectare / raw.investmentPerHectare, locale),
    },
  )

  return { entryId: entry.id, inputs, steps }
}
