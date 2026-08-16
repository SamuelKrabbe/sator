import type { DictKey } from '@/i18n'
import type { ComparisonEntry } from '@/features/calculator'

type Translate = (key: DictKey, params?: Record<string, string | number>) => string

// Two entries of one cultivar under different padroes read identically without the
// standard, so every surface names both.
export function entryLabel(entry: ComparisonEntry, t: Translate): string {
  const name = entry.cultivarName || '—'
  const standard = entry.standardName || t('calculator.standardOther')
  return `${name} (${standard})`
}
