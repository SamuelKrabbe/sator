import { describe, expect, it } from 'vitest'
import { parseCalculatedNumber, parseNumber, sanitizeNumericInputChars } from './numbers'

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
    expect(parseNumber(input)).toBe(expected)
  })

  it.each([[''], ['abc'], ['1,2,3'], ['1.2.3'], [','], ['.']])('rejects %s', (input) => {
    expect(parseNumber(input)).toBeNaN()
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
