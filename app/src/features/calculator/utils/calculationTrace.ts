import { parseCalculatedNumber, parseNumber, parsePercentage } from '@/utils/numbers'
import { toLocaleFormat } from '@/utils/formatting'
import type { ComparisonEntry } from '@/features/calculator'
import type { DictKey, Language } from '@/i18n'
import { computeRawResults } from './spvCalculations'

export interface TraceStep {
  labelKey: DictKey
  /** Uma frase simples: o que este passo significa no campo, não o que ele multiplica. */
  helpKey: DictKey
  /** A fórmula com os números desta entrada já substituídos. */
  expression: string
  value: string
}

export interface EntryTrace {
  entryId: string
  /** O que o usuário digitou, repetido para conferir a derivação contra isso. */
  inputs: { labelKey: DictKey; value: string }[]
  steps: TraceStep[]
}

// Um cliente refazendo a conta no papel precisa dos operandos, não de um valor arredondado
// para exibição; três casas é onde a conferência à mão ainda bate.
const num = (value: number, locale: string, max = 3) =>
  Number.isFinite(value) ? toLocaleFormat(value, locale, 0, max) : '-'

// Dinheiro nunca encurta para "1" ao lado de um "0,96" na mesma coluna.
const money = (value: number, locale: string) =>
  Number.isFinite(value) ? toLocaleFormat(value, locale, 2, 2) : '-'

// Mesmo motivo, uma casa: o card de indicador formata esta razão do mesmo jeito.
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
    // Não calculator.pricePerKgLabel: essa chave quer um parâmetro de símbolo de moeda que o
    // trace não tem por que repassar.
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
      // Quatro casas: ×10.000 só move a vírgula, então a linha reproduz o total. Com uma, o
      // cliente conferindo no papel lê 24 × 10.000 e chega a 240.000.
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
      // "Divide pelas plantas, depois vezes mil" fecha de cabeça para o cliente; a ÷ (b ÷ c) não.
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
