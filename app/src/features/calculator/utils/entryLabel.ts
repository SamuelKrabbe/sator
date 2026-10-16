import type { DictKey, Language } from '@/i18n'
import { LOCALE_BY_LANGUAGE } from '@/i18n'
import { formatCurrency, toLocaleFormat } from '@/utils/formatting'
import { parseNumber } from '@/utils/numbers'
import type { ComparisonEntry, FormState } from '@/features/calculator'

type Translate = (key: DictKey, params?: Record<string, string | number>) => string

// Two entries of one cultivar under different padroes read identically without the
// standard, so every surface names both. A real standard is part of how the seed
// is sold — "Marandu Golden" is the product's name, and bracketing it demotes it
// to a footnote. Only the fallback keeps its parentheses: there it is a note
// about a missing field, not a name.
export function entryLabel(entry: ComparisonEntry, t: Translate): string {
  const name = entry.cultivarName || '—'
  if (!entry.standardName) return `${name} (${t('calculator.standardOther')})`
  return `${name} ${entry.standardName}`
}

export interface EntryLabel {
  id: string
  // 'A' / 'B', and null whenever the names already tell the entries apart.
  chip: string | null
  // What prose should use: the chip when it exists, the cultivar name otherwise.
  short: string
  full: string
  // The one input that differs, for the legend. Null when nothing does.
  detail: string | null
  isAmbiguous: boolean
}

const CHIPS = ['A', 'B']

// Ordered by what a buyer is most likely to have changed between two quotes for
// the same cultivar. The first field that differs is the one worth naming.
const DISCRIMINATORS: {
  field: keyof FormState
  label: (value: string, t: Translate, language: Language) => string
}[] = [
  {
    field: 'pricePerKg',
    label: (value, t, language) => t('comparison.discPricePerKg', { value: formatCurrency(value, language) }),
  },
  {
    field: 'weightPerHectare',
    label: (value, t, language) => t('comparison.discWeightPerHectare', { value: decimal(value, language) }),
  },
  {
    field: 'customPMS',
    label: (value, t, language) => t('comparison.discPms', { value: decimal(value, language) }),
  },
  {
    field: 'purityPoint',
    label: (value, t, language) => t('comparison.discPurity', { value: decimal(value, language) }),
  },
  {
    field: 'viability',
    label: (value, t, language) => t('comparison.discViability', { value: decimal(value, language) }),
  },
  {
    field: 'germination',
    label: (value, t, language) => t('comparison.discGermination', { value: decimal(value, language) }),
  },
  {
    field: 'plantationMethod',
    label: (value, t) => t(value === 'throw' ? 'calculator.methodThrow' : 'calculator.methodInline'),
  },
  {
    field: 'plantationLineSpacing',
    label: (value, t, language) => t('comparison.discLineSpacing', { value: decimal(value, language) }),
  },
]

function decimal(value: string, language: Language): string {
  const parsed = parseNumber(value, language)
  return Number.isFinite(parsed) ? toLocaleFormat(parsed, LOCALE_BY_LANGUAGE[language], 0, 2) : value
}

function readField(entry: ComparisonEntry, field: keyof FormState): string {
  const value = entry.form?.[field]
  return typeof value === 'string' ? value.trim() : ''
}

// Numeric where both sides parse, so "8" and "8,0" are not reported as a change
// the user never made.
function sameValue(a: string, b: string, language: Language): boolean {
  if (a === b) return true
  const [x, y] = [parseNumber(a, language), parseNumber(b, language)]
  return Number.isFinite(x) && Number.isFinite(y) && x === y
}

// A field only discriminates when both entries actually carry it: an older
// snapshot missing one would otherwise read as a difference in every pair.
function findDiscriminator(entry: ComparisonEntry, other: ComparisonEntry, t: Translate, language: Language) {
  for (const { field, label } of DISCRIMINATORS) {
    const mine = readField(entry, field)
    const theirs = readField(other, field)
    if (!mine || !theirs || sameValue(mine, theirs, language)) continue
    return label(mine, t, language)
  }
  return null
}

// The label is the shortest unambiguous form. Distinct names need nothing; a
// collision earns a letter, and the legend carries what actually differs.
export function comparisonLabels(
  entries: ComparisonEntry[],
  t: Translate,
  language: Language,
): EntryLabel[] {
  const fulls = entries.map((entry) => entryLabel(entry, t))
  const names = entries.map((entry) => entry.cultivarName || '—')

  return entries.map((entry, index) => {
    const other = entries.find((_, i) => i !== index && fulls[i] === fulls[index])
    const isAmbiguous = !!other
    const chip = isAmbiguous ? (CHIPS[index] ?? String(index + 1)) : null
    const nameCollides = names.some((name, i) => i !== index && name === names[index])

    return {
      id: entry.id,
      chip,
      // Shortest form that still tells the entries apart: the bare name, then
      // the name with its standard, then the letter.
      short: chip ?? (nameCollides ? fulls[index] : names[index]),
      full: fulls[index],
      detail: other ? findDiscriminator(entry, other, t, language) : null,
      isAmbiguous,
    }
  })
}

// Keyed lookup for the surfaces that hold both entries but render them apart.
export function comparisonLabelsById(
  entries: ComparisonEntry[],
  t: Translate,
  language: Language,
): Record<string, EntryLabel> {
  return Object.fromEntries(comparisonLabels(entries, t, language).map((label) => [label.id, label]))
}
