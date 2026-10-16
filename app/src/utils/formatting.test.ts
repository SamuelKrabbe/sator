import { describe, expect, it } from 'vitest'
import { formatCount, formatCountValue, formatMass, formatValue } from './formatting'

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
    // 8,4 beside 240 read as two different measurements of one row.
    expect(formatCount(8.4, 'pt-BR', 240)).toBe('8')
    expect(formatCount(240, 'pt-BR', 240)).toBe('240')
    // Small row: the whole number keeps the tenth its neighbour needs.
    expect(formatCount(8, 'pt-BR', 9.4)).toBe('8,0')
    expect(formatCount(9.4, 'pt-BR', 9.4)).toBe('9,4')
  })

  it('never prints NaN or Infinity', () => {
    expect(formatCount(NaN, 'pt-BR')).toBe('-')
    expect(formatCount(Infinity, 'pt-BR')).toBe('-')
    // A broken neighbour must not turn a good number into a dash.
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
