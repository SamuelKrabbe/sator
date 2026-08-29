import { describe, it, expect } from 'vitest'
import { formatIndicator, INDICATOR_LABEL_KEY } from './comparisonFormat'
import { dictionaries, lookup } from '@/i18n'

describe('formatIndicator', () => {
  it('prints money as currency', () => {
    expect(formatIndicator('costPerHectare', 1250, 'pt', 'pt-BR')).toBe('R$ 1.250,00')
  })

  it('prints plants per hectare as a whole number', () => {
    expect(formatIndicator('plantsPerHectare', 400000.4, 'pt', 'pt-BR')).toBe('400.000')
  })

  it('prints per-m² counts whole — a tenth of a seed is noise on screen', () => {
    expect(formatIndicator('pvsPerM2', 40.44, 'pt', 'pt-BR')).toBe('40')
  })

  it('keeps the tenth below ten, where rounding would read as none at all', () => {
    expect(formatIndicator('plantsPerM2', 0.44, 'pt', 'pt-BR')).toBe('0,4')
  })

  it('keeps the tenth on the efficiency index, which is a ratio and not a count', () => {
    expect(formatIndicator('efficiencyIndex', 40.44, 'pt', 'pt-BR')).toBe('40,4')
    // A whole number keeps the tenth rather than sitting decimal-less beside it.
    expect(formatIndicator('efficiencyIndex', 999, 'pt', 'pt-BR')).toBe('999,0')
  })

  it('prints an em dash for an unusable value', () => {
    expect(formatIndicator('pvsPerM2', NaN, 'pt', 'pt-BR')).toBe('—')
    expect(formatIndicator('costPerHectare', Infinity, 'pt', 'pt-BR')).toBe('—')
  })
})

describe('INDICATOR_LABEL_KEY', () => {
  it('resolves every indicator to a real key in all three dictionaries', () => {
    for (const key of Object.values(INDICATOR_LABEL_KEY)) {
      for (const dict of Object.values(dictionaries)) {
        expect(lookup(dict, key)).toBeTruthy()
      }
    }
  })
})
