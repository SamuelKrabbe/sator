import { describe, it, expect } from 'vitest'
import { breakEvenPricePerKg, computeComparisonMetrics, projectOverArea } from './comparisonMetrics'
import type { ComparisonEntry } from '@/features/calculator'

// PMS 10 g, purity 100%, viability 100% ⇒ PVS/m² is weightPerHectare × 10.
// So 4 kg/ha gives 40 PVS/m² and 2,5 kg/ha gives 25 — the brief's own example.
function entry(overrides: {
  id: string
  weightPerHectare: string
  pricePerKg: string
  germination?: string
  plantationMethod?: 'throw' | 'inline'
  plantationLineSpacing?: string
}): ComparisonEntry {
  return {
    id: overrides.id,
    addedAt: 1,
    cultivarName: overrides.id,
    standardName: 'Revestida',
    form: {
      cultivarName: overrides.id,
      cultivarStandard: 'other',
      customPMS: '10',
      plantationMethod: overrides.plantationMethod ?? 'throw',
      plantationLineSpacing: overrides.plantationLineSpacing ?? '',
      purityPoint: '100',
      viability: '100',
      germination: overrides.germination ?? '100',
      weightPerHectare: overrides.weightPerHectare,
      pricePerKg: overrides.pricePerKg,
    },
    result: { pms: '10' },
  } as unknown as ComparisonEntry
}

const find = (m: ReturnType<typeof computeComparisonMetrics>, key: string) =>
  m.indicators.find((i) => i.key === key)!

describe('computeComparisonMetrics', () => {
  it("reproduces the brief's PVS advantage: 40 vs 25 is 60%", () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '2,5', pricePerKg: '30' }),
      'pt',
    )
    const pvs = find(m, 'pvsPerM2')
    expect(pvs.a).toBeCloseTo(40, 6)
    expect(pvs.b).toBeCloseTo(25, 6)
    expect(pvs.winner).toBe('a')
    expect(pvs.deltaPercent).toBeCloseTo(60, 6)
    expect(pvs.higherIsBetter).toBe(true)
  })

  it("reproduces the brief's established-plant advantage: 20 vs 12 is 66.7%", () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30', germination: '50' }),
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30', germination: '30' }),
      'pt',
    )
    const plants = find(m, 'plantsPerM2')
    expect(plants.a).toBeCloseTo(20, 6)
    expect(plants.b).toBeCloseTo(12, 6)
    expect(plants.deltaPercent).toBeCloseTo(66.6667, 3)
    expect(m.plantsPerHectareDifference).toBeCloseTo(80000, 6)
  })

  it('treats a lower cost per thousand plants as the winner', () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '20' }),
      'pt',
    )
    const cost = find(m, 'costPerThousandPlants')
    expect(cost.higherIsBetter).toBe(false)
    expect(cost.winner).toBe('b')
    expect(m.overallWinner).toBe('b')
  })

  it('reports a cost advantage as the saving, which can never pass 100%', () => {
    // 30 vs 20 per kg over the same stand: the winner costs a third less, and
    // "33,3% cheaper" is the only reading of that a buyer can act on. As a ratio
    // it would read 50%, which is the loser's surcharge, not the saving.
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '20' }),
      'pt',
    )
    const cost = find(m, 'costPerThousandPlants')
    expect(cost.deltaPercent).toBeCloseTo(33.3333, 3)
    expect(find(m, 'costPerHectare').deltaPercent).toBeCloseTo(33.3333, 3)
  })

  it('takes no winner and no percentage when a value is unusable', () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '0', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30' }),
      'pt',
    )
    const cost = find(m, 'costPerThousandPlants')
    expect(cost.winner).toBeNull()
    expect(cost.deltaPercent).toBeNull()
    expect(Number.isFinite(cost.a) && cost.a > 0).toBe(false)
  })

  it('takes no winner when the two are equal', () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30' }),
      'pt',
    )
    expect(find(m, 'pvsPerM2').winner).toBeNull()
    expect(m.overallWinner).toBeNull()
  })

  it('compares broadcast against inline on the m² basis and omits the linear rows', () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({
        id: 'b',
        weightPerHectare: '4',
        pricePerKg: '30',
        plantationMethod: 'inline',
        plantationLineSpacing: '50',
      }),
      'pt',
    )
    expect(m.basis).toBe('m2')
    expect(m.indicators.some((i) => i.key === 'pvsPerLinearM')).toBe(false)
    expect(find(m, 'pvsPerM2').a).toBeCloseTo(find(m, 'pvsPerM2').b, 6)
  })

  it('adds the linear rows when both are inline, leaving the m² rows spacing-free', () => {
    const m = computeComparisonMetrics(
      entry({
        id: 'a',
        weightPerHectare: '4',
        pricePerKg: '30',
        plantationMethod: 'inline',
        plantationLineSpacing: '50',
      }),
      entry({
        id: 'b',
        weightPerHectare: '4',
        pricePerKg: '30',
        plantationMethod: 'inline',
        plantationLineSpacing: '25',
      }),
      'pt',
    )
    expect(m.basis).toBe('m2+linear')
    const linear = find(m, 'pvsPerLinearM')
    expect(linear.a).toBeCloseTo(20, 6)
    expect(linear.b).toBeCloseTo(10, 6)
    expect(find(m, 'pvsPerM2').winner).toBeNull()
  })

  it('survives a snapshot with a missing pms rather than throwing', () => {
    const broken = entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' })
    const m = computeComparisonMetrics(
      { ...broken, result: {} as ComparisonEntry['result'] },
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30' }),
      'pt',
    )
    expect(m.overallWinner).toBeNull()
    expect(m.indicators.every((i) => i.winner === null)).toBe(true)
  })
})

describe('projectOverArea', () => {
  it('scales both per-hectare deltas by the area', () => {
    // cost/ha R$ 120 vs R$ 60; plants/ha 400 000 vs 200 000.
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '2', pricePerKg: '30' }),
      'pt',
    )
    const p = projectOverArea(m, 100)!
    expect(p.investmentDifference).toBeCloseTo(6000, 6)
    expect(p.cheaperSide).toBe('b')
    expect(p.plantsDifference).toBeCloseTo(20000000, 6)
    expect(p.morePlantsSide).toBe('a')
  })

  it('returns null for zero, negative and unparseable areas', () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '2', pricePerKg: '30' }),
      'pt',
    )
    expect(projectOverArea(m, 0)).toBeNull()
    expect(projectOverArea(m, -5)).toBeNull()
    expect(projectOverArea(m, NaN)).toBeNull()
  })
})

describe('breakEvenPricePerKg', () => {
  it('prices the losing side down to a tie on cost per thousand plants', () => {
    // a is R$ 0,30 per 1 000 plants; b is R$ 0,60, so b must reach R$ 60/ha to draw.
    const a = entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' })
    const b = entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30', germination: '50' })
    const be = breakEvenPricePerKg(a, b, 'pt')!
    expect(be.side).toBe('b')
    expect(be.price).toBeCloseTo(15, 6)
  })

  it('always prices the side that lost on cost, whichever side that is', () => {
    const a = entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' })
    const b = entry({ id: 'b', weightPerHectare: '4', pricePerKg: '10' })
    const be = breakEvenPricePerKg(a, b, 'pt')!
    expect(be.side).toBe('a')
    expect(be.price).toBeCloseTo(10, 6)
  })

  it('returns null when neither side wins on cost', () => {
    // Both land on R$ 0,30 per 1 000 plants — nothing to break even on.
    const a = entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' })
    const b = entry({ id: 'b', weightPerHectare: '2', pricePerKg: '30' })
    expect(breakEvenPricePerKg(a, b, 'pt')).toBeNull()
  })

  it('returns null when a snapshot cannot support the arithmetic', () => {
    const a = entry({ id: 'a', weightPerHectare: '0', pricePerKg: '30' })
    const b = entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30' })
    expect(breakEvenPricePerKg(a, b, 'pt')).toBeNull()
  })
})

describe('computeComparisonMetrics with calculated strings', () => {
  // result.pms is a JS-formatted number: "2.345" is 2,345 g, not 2345.
  it('reads a three-decimal pms as a fraction', () => {
    const a = entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' })
    a.result = { ...a.result, pms: '2.5' }
    const b = entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30' })
    b.result = { ...b.result, pms: '2.345' }

    const pvs = find(computeComparisonMetrics(a, b, 'pt'), 'pvsPerM2')

    expect(pvs.b).toBeCloseTo(400 / 2.345, 6)
  })
})
