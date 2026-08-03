import { describe, it, expect } from 'vitest'
import { springs, defaultSprings, type Spring } from './springs'

// M3 publishes damping *ratio*; the animation library consumes an absolute
// damping coefficient. These literals are the independently computed
// c = 2ζ√(k·m), m = 1 — hardcoded on purpose so a wrong formula in springs.ts
// produces a different number and fails here.
const EXPECTED: Record<string, { dampingRatio: number; stiffness: number; damping: number }> = {
  'expressive.spatial.default': { dampingRatio: 0.8, stiffness: 380, damping: 31.189741903388683 },
  'expressive.spatial.fast': { dampingRatio: 0.6, stiffness: 800, damping: 33.94112549695428 },
  'expressive.spatial.slow': { dampingRatio: 0.8, stiffness: 200, damping: 22.627416997969522 },
  'expressive.effects.default': { dampingRatio: 1.0, stiffness: 1600, damping: 80 },
  'expressive.effects.fast': { dampingRatio: 1.0, stiffness: 3800, damping: 123.28828005937953 },
  'expressive.effects.slow': { dampingRatio: 1.0, stiffness: 800, damping: 56.568542494923804 },
  'standard.spatial.default': { dampingRatio: 0.9, stiffness: 700, damping: 47.62352359916263 },
  'standard.spatial.fast': { dampingRatio: 0.9, stiffness: 1400, damping: 67.34983296193096 },
  'standard.spatial.slow': { dampingRatio: 0.9, stiffness: 300, damping: 31.176914536239796 },
  'standard.effects.default': { dampingRatio: 1.0, stiffness: 1600, damping: 80 },
  'standard.effects.fast': { dampingRatio: 1.0, stiffness: 3800, damping: 123.28828005937953 },
  'standard.effects.slow': { dampingRatio: 1.0, stiffness: 800, damping: 56.568542494923804 },
}

const at = (path: string): Spring => {
  const [scheme, group, speed] = path.split('.') as [
    keyof typeof springs,
    'spatial' | 'effects',
    'default' | 'fast' | 'slow',
  ]
  return springs[scheme][group][speed]
}

describe('springs', () => {
  it.each(Object.keys(EXPECTED))('%s matches the M3 source values', (path) => {
    const spring = at(path)
    const expected = EXPECTED[path]
    expect(spring.dampingRatio).toBe(expected.dampingRatio)
    expect(spring.stiffness).toBe(expected.stiffness)
    expect(spring.mass).toBe(1)
    expect(spring.damping).toBeCloseTo(expected.damping, 10)
  })

  it('never lets an effects spring overshoot', () => {
    for (const scheme of ['expressive', 'standard'] as const) {
      for (const speed of ['default', 'fast', 'slow'] as const) {
        expect(springs[scheme].effects[speed].dampingRatio).toBe(1)
      }
    }
  })

  it('shares the effects triple between the two schemes', () => {
    for (const speed of ['default', 'fast', 'slow'] as const) {
      expect(springs.expressive.effects[speed]).toEqual(springs.standard.effects[speed])
    }
  })

  it('defaults to the expressive scheme', () => {
    expect(defaultSprings).toBe(springs.expressive)
  })
})
