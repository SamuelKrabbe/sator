import type { DictKey } from '@/i18n'
import type { ComparisonEntry } from '@/features/calculator'

type Translate = (key: DictKey, params?: Record<string, string | number>) => string

// Two entries of the same cultivar under different padrões are a normal
// comparison, and they read identically without the standard — so every
// surface that names an entry names both parts.
export function entryLabel(entry: ComparisonEntry, t: Translate): string {
  const name = entry.cultivarName || '—'
  const standard = entry.standardName || t('calculator.standardOther')
  return `${name} (${standard})`
}
