import { describe, expect, it } from 'vitest'
import { parseNumber } from '@/utils/numbers'
import { computeRawResults } from './spvCalculations'
import { emptyForm, formatInputNumber, normalizeForm, requiredWeightPerHectare, sameForm } from './formState'

const base = {
  ...emptyForm,
  plantationMethod: 'throw' as const,
  purityPoint: '98',
  viability: '90',
  germination: '85',
  quantityMode: 'target' as const,
  plantTarget: '30',
}

describe('requiredWeightPerHectare', () => {
  it('rounds a broadcast requirement up to 0.1', () => {
    expect(requiredWeightPerHectare(base, 200, 'pt')).toBe(80.1)
  })

  it('divides by the spacing in metres when inline', () => {
    const form = { ...base, plantationMethod: 'inline' as const, plantationLineSpacing: '50', plantTarget: '15' }
    expect(requiredWeightPerHectare(form, 200, 'pt')).toBe(80.1)
  })

  it('does not bump an exact value', () => {
    const form = { ...base, purityPoint: '100', viability: '100', germination: '100', plantTarget: '32' }
    expect(requiredWeightPerHectare(form, 250, 'pt')).toBe(80)
  })

  it('does not bump float noise', () => {
    const form = { ...base, purityPoint: '100', viability: '100', germination: '70', plantTarget: '2,1' }
    expect(requiredWeightPerHectare(form, 1000, 'pt')).toBe(30)
  })

  it('reaches the target when run forward', () => {
    const weight = requiredWeightPerHectare(base, 200, 'pt')
    const filled = { ...base, weightPerHectare: formatInputNumber(weight as number, 'pt') }
    expect(computeRawResults(filled, 200, 'pt').establishedPlantsPerM2).toBeGreaterThanOrEqual(30)
  })

  it('is null when an input is invalid', () => {
    expect(requiredWeightPerHectare({ ...base, purityPoint: '' }, 200, 'pt')).toBeNull()
    expect(requiredWeightPerHectare(base, 0, 'pt')).toBeNull()
    expect(requiredWeightPerHectare({ ...base, plantTarget: '' }, 200, 'pt')).toBeNull()
    expect(requiredWeightPerHectare({ ...base, plantationMethod: 'inline' }, 200, 'pt')).toBeNull()
  })
})

describe('formatInputNumber', () => {
  it('uses the language decimal mark and reads back through parseNumber', () => {
    expect(formatInputNumber(80.1, 'pt')).toBe('80,1')
    expect(formatInputNumber(80.1, 'en')).toBe('80.1')
    expect(parseNumber(formatInputNumber(80.1, 'pt'), 'pt')).toBe(80.1)
    expect(parseNumber(formatInputNumber(80.1, 'en'), 'en')).toBe(80.1)
  })

  it('has no grouping separator, which pt would read as thousands', () => {
    expect(formatInputNumber(1234.5, 'pt')).toBe('1234,5')
    expect(parseNumber('1234,5', 'pt')).toBe(1234.5)
  })

  it('drops a trailing .0', () => {
    expect(formatInputNumber(80, 'pt')).toBe('80')
  })
})

describe('normalizeForm', () => {
  it('reads a form cached before the reverse calculation as kg/ha mode', () => {
    const { quantityMode, plantTarget, ...cached } = base
    void quantityMode
    void plantTarget
    const form = normalizeForm(cached)
    expect(form.quantityMode).toBe('weight')
    expect(form.plantTarget).toBe('')
    expect(form.purityPoint).toBe('98')
  })

  it('falls back on a value of the wrong shape', () => {
    const form = normalizeForm({ quantityMode: 'x', plantTarget: 3 } as never)
    expect(form.quantityMode).toBe('weight')
    expect(form.plantTarget).toBe('')
  })

  it('keeps the target mode and its target', () => {
    const form = normalizeForm({ quantityMode: 'target', plantTarget: '30' })
    expect(form.quantityMode).toBe('target')
    expect(form.plantTarget).toBe('30')
  })
})

describe('sameForm', () => {
  it('is true for equal field values and false when one differs', () => {
    expect(sameForm(base, { ...base })).toBe(true)
    expect(sameForm(base, { ...base, pricePerKg: '99' })).toBe(false)
    expect(sameForm(base, { ...base, quantityMode: 'weight' })).toBe(false)
  })

  it('reads a missing field as null on both sides', () => {
    expect(sameForm({} as never, { customPMS: null } as never)).toBe(true)
  })
})
