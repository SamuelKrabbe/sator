import { describe, expect, it } from 'vitest'
import { computeAreaResult } from './areaResult'

describe('computeAreaResult', () => {
  it('scales the per-hectare figures by the typed area', () => {
    expect(computeAreaResult('10', '15', '375', 'en')).toEqual({ areaHa: 10, totalSeeds: 150, totalInvestment: 3750 })
  })

  it('reads a Portuguese decimal comma', () => {
    expect(computeAreaResult('2,5', '4,2', '100', 'pt')).toEqual({ areaHa: 2.5, totalSeeds: 10.5, totalInvestment: 250 })
  })

  it('is null for a blank, zero or unreadable area', () => {
    expect(computeAreaResult('', '15', '375', 'pt')).toBeNull()
    expect(computeAreaResult('0', '15', '375', 'pt')).toBeNull()
    expect(computeAreaResult('abc', '15', '375', 'pt')).toBeNull()
  })
})
