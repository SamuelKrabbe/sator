import type { DictKey, Language } from '@/i18n'
import { LOCALE_BY_LANGUAGE } from '@/i18n'
import { formatCurrency, toLocaleFormat } from '@/utils/formatting'
import { parseNumber } from '@/utils/numbers'
import type { ComparisonEntry, FormState } from '@/features/calculator'

type Translate = (key: DictKey, params?: Record<string, string | number>) => string

/**
 * Um cultivar sob dois padrões fica idêntico sem o padrão. "Marandu Golden" é o nome do
 * produto, então só o fallback de campo ausente vai entre parênteses.
 */
export function entryLabel(entry: ComparisonEntry, t: Translate): string {
  const name = entry.cultivarName || '—'
  if (!entry.standardName) return `${name} (${t('calculator.standardOther')})`
  return `${name} ${entry.standardName}`
}

export interface EntryLabel {
  id: string
  /** 'A' / 'B', e null sempre que os nomes já distinguem as entradas. */
  chip: string | null
  /** O que o texto corrido usa: o chip quando existe, senão o nome do cultivar. */
  short: string
  full: string
  /** O único input que difere, para a legenda. Null quando nenhum difere. */
  detail: string | null
  isAmbiguous: boolean
}

const CHIPS = ['A', 'B']

// Ordenado pelo que o comprador mais provavelmente mudou entre duas cotações do mesmo
// cultivar. O primeiro campo que difere é o que vale nomear.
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

// Numérico quando os dois lados parseiam, para "8" e "8,0" não virarem uma mudança
// que o usuário nunca fez.
function sameValue(a: string, b: string, language: Language): boolean {
  if (a === b) return true
  const [x, y] = [parseNumber(a, language), parseNumber(b, language)]
  return Number.isFinite(x) && Number.isFinite(y) && x === y
}

// Um campo só discrimina quando as duas entradas o têm: um snapshot antigo sem ele
// pareceria uma diferença em todo par.
function findDiscriminator(entry: ComparisonEntry, other: ComparisonEntry, t: Translate, language: Language) {
  for (const { field, label } of DISCRIMINATORS) {
    const mine = readField(entry, field)
    const theirs = readField(other, field)
    if (!mine || !theirs || sameValue(mine, theirs, language)) continue
    return label(mine, t, language)
  }
  return null
}

/**
 * O rótulo é a forma mais curta sem ambiguidade. Nomes distintos não precisam de nada;
 * uma colisão ganha uma letra, e a legenda mostra o que de fato difere.
 */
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
      // Forma mais curta que ainda distingue as entradas: o nome puro, depois o nome com o
      // padrão, depois a letra.
      short: chip ?? (nameCollides ? fulls[index] : names[index]),
      full: fulls[index],
      detail: other ? findDiscriminator(entry, other, t, language) : null,
      isAmbiguous,
    }
  })
}

/** Busca por id para as superfícies que têm as duas entradas mas as renderizam separadas. */
export function comparisonLabelsById(
  entries: ComparisonEntry[],
  t: Translate,
  language: Language,
): Record<string, EntryLabel> {
  return Object.fromEntries(comparisonLabels(entries, t, language).map((label) => [label.id, label]))
}
