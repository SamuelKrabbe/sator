import { describe, expect, it } from 'vitest'
import { parseCalculatedNumber, parseNumber, parsePercentage, sanitizeNumericInputChars } from './numbers'

describe('parseNumber', () => {
  it.each([
    ['25', 25],
    ['1,5', 1.5],
    ['1.5', 1.5],
    ['0.5', 0.5],
    ['0,125', 0.125],
    ['1.250', 1250],
    ['0.500', 0.5],
    ['1.250,5', 1250.5],
    ['12.345.678', 12345678],
    ['12.345.678,25', 12345678.25],
    ['1.25', 1.25],
    ['1.2500', 1.25],
    ['1234.5', 1234.5],
    ['1234.567', 1234.567],
    ['.5', 0.5],
    [' 1 250,5 ', 1250.5],
  ])('parses %s as %d', (input, expected) => {
    expect(parseNumber(input, 'pt')).toBe(expected)
  })

  it.each([[''], ['abc'], ['1,2,3'], ['1.2.3'], [','], ['.']])('rejects %s', (input) => {
    expect(parseNumber(input, 'pt')).toBeNaN()
  })
})

describe('parseNumber by language', () => {
  // PMS is routinely typed with three decimals: reading "1.125" as 1125 is off by 1000x.
  it('reads a lone dot as the decimal point under en, whatever follows it', () => {
    expect(parseNumber('1.125', 'en')).toBe(1.125)
    expect(parseNumber('1.250', 'en')).toBe(1.25)
    expect(parseNumber('12.345.678', 'en')).toBeNaN()
    expect(parseNumber('1.250,5', 'en')).toBeNaN()
  })

  it.each(['pt', 'es'] as const)('keeps the grouped-thousands rule under %s', (language) => {
    expect(parseNumber('1.125', language)).toBe(1125)
    expect(parseNumber('1.250,5', language)).toBe(1250.5)
  })

  it.each(['pt', 'en', 'es'] as const)('accepts a comma decimal under %s', (language) => {
    expect(parseNumber('1,5', language)).toBe(1.5)
    expect(parseNumber('0,125', language)).toBe(0.125)
  })
})

describe('parsePercentage', () => {
  it('divides the language-aware parse by 100', () => {
    expect(parsePercentage('98,5', 'pt')).toBe(0.985)
    expect(parsePercentage('1.125', 'en')).toBe(0.01125)
  })
})

describe('parseCalculatedNumber', () => {
  it('reads a machine-formatted dot decimal literally, never as a thousands separator', () => {
    expect(parseCalculatedNumber('1.234')).toBe(1.234)
    expect(parseCalculatedNumber('375.5')).toBe(375.5)
    expect(parseCalculatedNumber('12')).toBe(12)
  })

  it.each([[''], ['  '], [undefined], [null], ['abc']])('yields NaN for %s', (input) => {
    expect(parseCalculatedNumber(input)).toBeNaN()
  })
})

describe('sanitizeNumericInputChars', () => {
  it('keeps digits, commas and dots only', () => {
    expect(sanitizeNumericInputChars('1.250,5 kg')).toBe('1.250,5')
  })
})
