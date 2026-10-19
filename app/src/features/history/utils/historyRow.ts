import type { DictKey, Language } from '@/i18n'
import { formatCountValue, formatValue } from '@/utils/formatting'
import { normalizeForSearch } from '@/utils/search'
import { comparisonLabels } from '@/features/calculator/utils/entryLabel'
import type { ComparisonEntry } from '@/features/calculator/types/comparison'
import { isComparisonHistory, type CalculationHistoryEntry, type HistoryEntry } from '../types'

export type Translate = (key: DictKey, params?: Record<string, string | number>) => string

interface TextContext {
  t: Translate
  locale: string
  language: Language
}

// 'other' is stored without a name, because its label is the reader's language, not the writer's.
function standardLabel(entry: CalculationHistoryEntry | ComparisonEntry, t: Translate): string {
  return entry.form.cultivarStandard === 'other' ? t('calculator.standardOther') : entry.standardName
}

export function historyHeadline(entry: HistoryEntry, { t, language }: TextContext): string {
  if (isComparisonHistory(entry)) {
    return comparisonLabels(entry.entries, t, language)
      .map((label) => (label.chip ? label.full : label.short))
      .join(' × ')
  }
  return [entry.cultivarName, standardLabel(entry, t)].filter(Boolean).join(' · ')
}

export function historyResultLine(entry: HistoryEntry, { t, locale, language }: TextContext): string {
  if (isComparisonHistory(entry)) {
    const [a, b] = comparisonLabels(entry.entries, t, language)
    // Identical names are told apart by the one input that differs.
    return a.detail && b.detail ? `${t('history.comparisonLine')} · ${a.detail} × ${b.detail}` : t('history.comparisonLine')
  }
  const { form, result } = entry
  const isThrow = form.plantationMethod === 'throw'
  const unit = t(isThrow ? 'calculator.unitM2' : 'calculator.unitLinearM')
  const params = {
    spv: formatCountValue(isThrow ? result.pureAndViableSeedsPerM2 : result.pureAndViableSeedsPerLinearM, locale),
    unit,
    weight: formatValue(form.weightPerHectare, locale, language),
  }
  return form.quantityMode === 'target'
    ? t('history.targetResultLine', { ...params, target: formatValue(form.plantTarget, locale, language) })
    : t('history.resultLine', params)
}

// Only a delivered PDF knows who the calculation was for.
export function historyClientLine(entry: HistoryEntry, t: Translate): string {
  if (entry.clientName && entry.farmName) return t('history.clientFarm', { client: entry.clientName, farm: entry.farmName })
  return entry.clientName ?? entry.farmName ?? ''
}

export function historyRowLabel(entry: HistoryEntry, { time, ...context }: TextContext & { time: string }): string {
  return [historyHeadline(entry, context), historyResultLine(entry, context), historyClientLine(entry, context.t), time]
    .filter(Boolean)
    .join(', ')
}

export function matchesHistoryQuery(entry: HistoryEntry, query: string, t: Translate): boolean {
  const needle = normalizeForSearch(query.trim())
  if (!needle) return true
  const subjects = isComparisonHistory(entry)
    ? entry.entries.flatMap((side) => [side.cultivarName, standardLabel(side, t)])
    : [entry.cultivarName, standardLabel(entry, t)]
  return [...subjects, entry.clientName, entry.farmName].some(
    (field) => field && normalizeForSearch(field).includes(needle),
  )
}
