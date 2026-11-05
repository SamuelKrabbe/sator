import { describe, expect, it, vi } from 'vitest'
import { dateTimeFormat, formatCount, formatCountValue, formatCurrency, formatMass, formatValue } from './formatting'

describe('formatCount', () => {
  it('drops the decimal once the count is worth counting whole', () => {
    expect(formatCount(127.4, 'pt-BR')).toBe('127')
    expect(formatCount(127.6, 'pt-BR')).toBe('128')
    expect(formatCount(10, 'pt-BR')).toBe('10')
  })

  it('keeps one decimal below ten, where the tenth is the whole signal', () => {
    expect(formatCount(9.94, 'pt-BR')).toBe('9,9')
    expect(formatCount(0.4, 'pt-BR')).toBe('0,4')
  })

  it('groups thousands in the active locale', () => {
    expect(formatCount(12345.6, 'pt-BR')).toBe('12.346')
    expect(formatCount(12345.6, 'en-US')).toBe('12,346')
  })

  it('lets the row scale decide, so neighbours never round differently', () => {
    // 8,4 ao lado de 240 parecia duas medidas diferentes da mesma linha.
    expect(formatCount(8.4, 'pt-BR', 240)).toBe('8')
    expect(formatCount(240, 'pt-BR', 240)).toBe('240')
    // Linha pequena: o número inteiro mantém o décimo de que o vizinho precisa.
    expect(formatCount(8, 'pt-BR', 9.4)).toBe('8,0')
    expect(formatCount(9.4, 'pt-BR', 9.4)).toBe('9,4')
  })

  it('never prints NaN or Infinity', () => {
    expect(formatCount(NaN, 'pt-BR')).toBe('-')
    expect(formatCount(Infinity, 'pt-BR')).toBe('-')
    // Um vizinho quebrado não pode transformar um número bom em traço.
    expect(formatCount(8.4, 'pt-BR', NaN)).toBe('8')
  })
})

describe('formatCountValue', () => {
  it('reads the stored string form a snapshot carries', () => {
    expect(formatCountValue('127.4', 'pt-BR')).toBe('127')
  })

  it('dashes a field an older snapshot never wrote', () => {
    expect(formatCountValue(undefined, 'pt-BR')).toBe('-')
    expect(formatCountValue('', 'pt-BR')).toBe('-')
  })
})

describe('formatMass', () => {
  it('keeps two significant digits below ten, so a small mass never reads as zero', () => {
    expect(formatMass(0.15, 'pt-BR')).toBe('0,15')
    expect(formatMass(0.004, 'pt-BR')).toBe('0,004')
    expect(formatMass(1.234, 'pt-BR')).toBe('1,2')
  })

  it('rounds to whole units from ten up', () => {
    expect(formatMass(10.4, 'pt-BR')).toBe('10')
    expect(formatMass(1507.5, 'pt-BR')).toBe('1.508')
  })

  it('prints zero as zero and never prints NaN', () => {
    expect(formatMass(0, 'pt-BR')).toBe('0')
    expect(formatMass(NaN, 'pt-BR')).toBe('-')
  })
})

describe('formatValue', () => {
  it('parses a typed string under the given language', () => {
    expect(formatValue('1.125', 'en-US', 'en', ' g')).toBe('1.125 g')
    expect(formatValue('1.125', 'en-US', 'pt', ' g')).toBe('1,125 g')
  })
})

// O sheet do histórico formata alguns números por linha; criar um formatter para cada
// custava 160 ms ao abrir e 230 ms em três teclas de busca a 6x CPU.
describe('formatter reuse', () => {
  it('builds one Intl.NumberFormat per locale and options, however many numbers it formats', () => {
    const Original = Intl.NumberFormat
    const construct = vi.spyOn(Intl, 'NumberFormat').mockImplementation(function (locale?: string | string[], options?: Intl.NumberFormatOptions) {
      return new Original(locale, options)
    } as unknown as typeof Intl.NumberFormat)
    try {
      for (let i = 0; i < 50; i++) {
        formatValue(String(i + 0.5), 'de-AT', 'pt')
        formatCount(i + 0.5, 'de-AT')
        formatMass(i + 0.5, 'de-AT')
        formatCurrency(i + 0.5, 'pt')
      }
      // Cinco combinações distintas: valor, contagem inteira, contagem com uma casa, massa pequena, moeda.
      expect(construct.mock.calls.length).toBeLessThanOrEqual(5)
    } finally {
      construct.mockRestore()
    }
  })

  it('hands back the same date formatter for the same locale and options', () => {
    expect(dateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })).toBe(dateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }))
    expect(dateTimeFormat('pt-BR', { hour: '2-digit' })).not.toBe(dateTimeFormat('en-US', { hour: '2-digit' }))
  })

  it('keeps formatting identical to the uncached call', () => {
    expect(formatCurrency('1234.5', 'pt')).toBe('R$ 1.234,50')
    expect(formatCurrency('1234.5', 'en')).toBe('US$ 1,234.50')
    expect(formatValue('0.1234', 'pt-BR', 'en')).toBe('0,123')
  })
})
