import { describe, expect, it } from 'vitest'
import { emptyForm } from './formState'
import { readCalculatorLoad } from './calculatorLoad'

describe('readCalculatorLoad', () => {
  it('reads a cultivar and an edit load', () => {
    expect(readCalculatorLoad({ calculatorLoad: { kind: 'cultivar', cultivarName: 'Marandu' } })).toEqual({
      kind: 'cultivar',
      cultivarName: 'Marandu',
    })
    expect(readCalculatorLoad({ calculatorLoad: { kind: 'edit', entryId: 'a' } })).toEqual({ kind: 'edit', entryId: 'a' })
  })

  it('reads a restore load, normalising a form stored by an older build', () => {
    const stored = { cultivarName: 'Marandu', purityPoint: '99' }

    const load = readCalculatorLoad({ calculatorLoad: { kind: 'restore', historyId: 'h1', form: stored, areaHa: '12' } })

    expect(load).toEqual({
      kind: 'restore',
      historyId: 'h1',
      form: { ...emptyForm, cultivarName: 'Marandu', purityPoint: '99' },
      areaHa: '12',
    })
  })

  it('leaves the area out of a restore load that had none', () => {
    const load = readCalculatorLoad({ calculatorLoad: { kind: 'restore', historyId: 'h1', form: {} } })

    expect(load).not.toHaveProperty('areaHa')
  })

  it('rejects a restore load without an id or a form', () => {
    expect(readCalculatorLoad({ calculatorLoad: { kind: 'restore', form: {} } })).toBeNull()
    expect(readCalculatorLoad({ calculatorLoad: { kind: 'restore', historyId: 'h1', form: 'x' } })).toBeNull()
  })

  it('rejects anything that is not a known load', () => {
    expect(readCalculatorLoad(null)).toBeNull()
    expect(readCalculatorLoad({ calculatorLoad: { kind: 'nope' } })).toBeNull()
    expect(readCalculatorLoad({})).toBeNull()
  })
})
