import { describe, expect, it } from 'vitest'
import { emptyForm } from './formState'
import { pureViableKgPerHectare, targetSuggestions } from './cultivarGuidance'

const form = { ...emptyForm, plantationMethod: 'throw' as const, purityPoint: '80', viability: '75' }

describe('targetSuggestions', () => {
  it('offers both ends of the published target for a broadcast sowing', () => {
    expect(targetSuggestions({ lower: '10', upper: '15' }, form, 'pt')).toEqual([10, 15])
  })

  it('converts per m² to per linear metre at the row spacing', () => {
    const inline = { ...form, plantationMethod: 'inline' as const, plantationLineSpacing: '45' }
    expect(targetSuggestions({ lower: '10', upper: '15' }, inline, 'pt')).toEqual([4.5, 6.8])
  })

  it('offers nothing inline until the spacing is known', () => {
    const inline = { ...form, plantationMethod: 'inline' as const, plantationLineSpacing: '' }
    expect(targetSuggestions({ lower: '10', upper: '15' }, inline, 'pt')).toEqual([])
  })

  it('offers one value once when the ends match or one is missing', () => {
    expect(targetSuggestions({ lower: '12', upper: '12' }, form, 'pt')).toEqual([12])
    expect(targetSuggestions({ lower: null, upper: '20' }, form, 'pt')).toEqual([20])
    expect(targetSuggestions(null, form, 'pt')).toEqual([])
  })
})

describe('pureViableKgPerHectare', () => {
  it('scales the commercial weight by purity and viability', () => {
    expect(pureViableKgPerHectare(form, '10', 'pt')).toBeCloseTo(6)
    expect(pureViableKgPerHectare(form, '7,5', 'pt')).toBeCloseTo(4.5)
  })

  it('is null while an input is missing', () => {
    expect(pureViableKgPerHectare({ ...form, viability: '' }, '10', 'pt')).toBeNull()
    expect(pureViableKgPerHectare(form, '', 'pt')).toBeNull()
  })
})
