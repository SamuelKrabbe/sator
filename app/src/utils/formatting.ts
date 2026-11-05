import { LOCALE_BY_LANGUAGE, type Language } from "@/i18n"
import { parseCalculatedNumber, parseNumber } from "@/utils/numbers"

// Criar um formatter Intl custa muito mais que usar um, e uma lista formata vários
// números por linha, então cada par locale/opções é criado uma vez.
const numberFormats = new Map<string, Intl.NumberFormat>()

function numberFormat(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${options.minimumFractionDigits ?? ''}|${options.maximumFractionDigits ?? ''}|${options.maximumSignificantDigits ?? ''}`
  let format = numberFormats.get(key)
  if (!format) {
    format = new Intl.NumberFormat(locale, options)
    numberFormats.set(key, format)
  }
  return format
}

const dateFormats = new Map<string, Intl.DateTimeFormat>()

export function dateTimeFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`
  let format = dateFormats.get(key)
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options)
    dateFormats.set(key, format)
  }
  return format
}

export function toLocaleFormat(value: number, locale: string, minDecimals = 0, maxDecimals = 3): string {
  return numberFormat(locale, { minimumFractionDigits: minDecimals, maximumFractionDigits: maxDecimals }).format(value)
}

export function toDisplayFormat(value: number | null | undefined, locale: string, minDecimals = 0, maxDecimals = 3): string {
  if (value === null || value === undefined) return ""
  if (Number.isNaN(value)) return "-"
  return toLocaleFormat(value, locale, minDecimals, maxDecimals)
}

// Um décimo de planta é ruído, exceto abaixo de 10, onde 0,4 não pode parecer zero. `scale`
// é o maior valor da linha, para "8,4" ao lado de "240" não parecer outra medida.
export function formatCount(value: number, locale: string, scale = value): string {
  if (!Number.isFinite(value)) return '-'
  const decimals = Number.isFinite(scale) && Math.abs(scale) < 10 ? 1 : 0
  return toLocaleFormat(value, locale, decimals, decimals)
}

export function formatCountValue(
  value: string | number | null | undefined,
  locale: string,
  scale?: number,
): string {
  if (value === null || value === undefined || value === '') return '-'
  // Uma string guardada é resultado calculado (formatado em JS), nunca texto digitado.
  const num = typeof value === 'string' ? parseCalculatedNumber(value) : value
  return formatCount(num, locale, scale ?? num)
}

// Quantidade de compra: quilos inteiros quando já vale contar inteiro, mas os poucos
// gramas de uma área pequena não podem virar "0" ao lado de um investimento não nulo.
export function formatMass(value: number, locale: string): string {
  if (!Number.isFinite(value)) return '-'
  if (Math.abs(value) >= 10) return toLocaleFormat(value, locale, 0, 0)
  return numberFormat(locale, { maximumSignificantDigits: 2 }).format(value)
}

// Snapshots de um build antigo podem não ter um campo, e um número ausente tem de
// virar traço, não derrubar a tela que o lê.
export function formatValue(value: string | number | null | undefined, locale: string, language: Language, suffix = ''): string {
  if (value === null || value === undefined) return '-';
  const num = typeof value === 'string' ? parseNumber(value, language) : value;
  if (Number.isNaN(num)) return '-';
  return toLocaleFormat(num, locale) + suffix;
};

// pt → R$ (real), en/es → US$ (USD), mesmo número: sem conversão de câmbio, fora de escopo.
export function formatCurrency(value: string | number | null | undefined, language: Language): string {
  const num = value === null || value === undefined ? NaN : typeof value === 'string' ? parseNumber(value, language) : value;
  const locale = LOCALE_BY_LANGUAGE[language];

  if (language === 'pt') {
    if (Number.isNaN(num)) return 'R$ -';
    return 'R$ ' + numberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num);
  }

  if (Number.isNaN(num)) return 'US$ -';
  return 'US$ ' + numberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num);
};

// Uma vantagem derivada, não um dado digitado: o décimo sempre aparece, para um "5,0%"
// nunca ficar ao lado de um "4,2%" parecendo medida mais grosseira.
export function formatDeltaPercent(value: number, locale: string): string {
  if (!Number.isFinite(value)) return '-'
  return toLocaleFormat(value, locale, 1, 1) + '%'
}

export function formatPercentage(value: string | number, locale: string, language: Language): string {
  const num = typeof value === 'string' ? parseNumber(value, language) : value;
  if (Number.isNaN(num)) return '-';
  return toLocaleFormat(num, locale) + '%';
};
