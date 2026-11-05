import type { DictKey, Language } from '@/i18n'
import { formatCountValue, formatCurrency, formatDeltaPercent, formatMass, formatValue, toLocaleFormat } from '@/utils/formatting'
import { parseCalculatedNumber, parseNumber } from '@/utils/numbers'
import type { ComparisonEntry, FormState, Result } from '@/features/calculator'
import { formatIndicator } from './comparisonFormat'
import type { ComparisonMetrics } from './comparisonMetrics'
import { buildComparisonReport } from './comparisonReport'
import type { EntryLabel } from './entryLabel'

type Translate = (key: DictKey, params?: Record<string, string | number>) => string

export interface ResultShareInput {
  form: FormState
  result: Result
  standardName: string
  areaHa: number | null
  t: Translate
  language: Language
  locale: string
}

/** Linhas simples, sem link: o texto cai em chats e notas, onde marcação vira ruído. */
export function buildResultShareText({ form, result, standardName, areaHa, t, language, locale }: ResultShareInput): string {
  const isThrow = form.plantationMethod === 'throw'
  const unit = isThrow ? t('calculator.unitM2') : t('calculator.unitLinearM')
  const line = (label: string, value: string) => `${label}: ${value}`

  const lines = [
    t('calculator.resultsTitle'),
    line(t('calculator.cultivarLabel'), form.cultivarName),
    line(t('calculator.standardLabel'), standardName),
    line(t('calculator.methodLabel'), t(isThrow ? 'calculator.methodThrow' : 'calculator.methodInline')),
    ...(form.quantityMode === 'target'
      ? [
          line(t('pdf.target'), t('calculator.targetValue', { value: formatValue(form.plantTarget, locale, language), unit })),
          t('calculator.requiredWeight', { value: formatValue(form.weightPerHectare, locale, language) }),
        ]
      : []),
    line(
      t('calculator.pureSeedsPerUnit', { unit }),
      formatCountValue(isThrow ? result.pureAndViableSeedsPerM2 : result.pureAndViableSeedsPerLinearM, locale),
    ),
    line(
      t('calculator.establishedPlantsPerUnit', { unit }),
      formatCountValue(isThrow ? result.establishedPlantsPerM2 : result.establishedPlantsPerLinearM, locale),
    ),
    line(t('calculator.totalInvestmentPerHa'), formatCurrency(result.investmentPerHectare, language)),
  ]

  if (areaHa !== null) {
    lines.push(
      line(t('calculator.areaLabel'), toLocaleFormat(areaHa, locale)),
      line(t('calculator.totalSeeds'), `${formatMass(areaHa * parseNumber(form.weightPerHectare, language), locale)} kg`),
      line(
        t('calculator.totalInvestment'),
        formatCurrency(areaHa * parseCalculatedNumber(result.investmentPerHectare), language),
      ),
    )
  }

  return lines.join('\n')
}

export interface ComparisonShareInput {
  a: ComparisonEntry
  b?: ComparisonEntry
  metrics: ComparisonMetrics | null
  labels: Record<string, EntryLabel>
  t: Translate
  language: Language
  locale: string
}

export function buildComparisonShareText({ a, b, metrics, labels, t, language, locale }: ComparisonShareInput): string {
  const entries = b ? [a, b] : [a]
  const entryLines = entries.map((entry) => {
    const label = labels[entry.id]
    return label.chip ? `${label.chip}: ${label.full}` : label.full
  })

  const sections = [[t('comparison.title'), ...entryLines].join('\n')]
  if (metrics && b) {
    sections.push(
      ...buildComparisonReport(
        metrics,
        a,
        b,
        t,
        (key, value) => formatIndicator(key, value, language, locale),
        (value) => formatDeltaPercent(value, locale),
        labels,
      ),
    )
  }
  return sections.join('\n\n')
}

const methodPhrase = (method: FormState['plantationMethod'], t: Translate) =>
  t(method === 'throw' ? 'pdf.methodPhraseThrow' : 'pdf.methodPhraseInline')

/** A legenda que acompanha um PDF compartilhado, seguida do mesmo resumo de "Enviar resumo". */
export function buildResultPdfMessage(input: ResultShareInput & { clientName: string }): string {
  const { form, t, clientName } = input
  const params = { client: clientName.trim(), cultivar: form.cultivarName, method: methodPhrase(form.plantationMethod, t) }
  const intro = params.client ? t('pdf.shareMessage', params) : t('pdf.shareMessageNoClient', params)
  return `${intro}\n\n${buildResultShareText(input)}`
}

export function buildComparisonPdfMessage(input: ComparisonShareInput & { b: ComparisonEntry; clientName: string }): string {
  const { a, b, t, clientName } = input
  // Uma só frase de método não descreve duas entradas plantadas de jeitos diferentes.
  const sameMethod = a.form.plantationMethod === b.form.plantationMethod
  const params = {
    client: clientName.trim(),
    a: a.cultivarName,
    b: b.cultivarName,
    method: sameMethod ? methodPhrase(a.form.plantationMethod, t) : '',
  }
  const intro = params.client ? t('comparison.pdfShareMessage', params) : t('comparison.pdfShareMessageNoClient', params)
  return `${intro}\n\n${buildComparisonShareText(input)}`
}
