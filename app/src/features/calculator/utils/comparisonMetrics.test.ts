import { describe, it, expect } from 'vitest'
import { breakEvenPricePerKg, computeComparisonMetrics, projectOverArea } from './comparisonMetrics'
import type { ComparisonEntry } from '@/features/calculator'

// PMS 10 g, pureza 100%, viabilidade 100% ⇒ PVS/m² é weightPerHectare × 10.
// Então 4 kg/ha dá 40 PVS/m² e 2,5 kg/ha dá 25: o exemplo do próprio briefing.
function entry(overrides: {
  id: string
  weightPerHectare: string
  pricePerKg: string
  germination?: string
  purityPoint?: string
  viability?: string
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
      purityPoint: overrides.purityPoint ?? '100',
      viability: overrides.viability ?? '100',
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
    // 30 contra 20 por kg sobre o mesmo estande: "33,3% mais barato" é a leitura útil ao
    // comprador; como razão daria 50%, o acréscimo do perdedor e não a economia.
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

  it('calls float noise a tie: differing only in kg/ha leaves cost per 1 000 plants equal', () => {
    // 3 e 4 kg/ha a um preço e uma taxa de estande: a razão é igual na matemática mas não
    // bit a bit (~1e-14), o que já coroou um lado com "0,0% melhor".
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '3', purityPoint: '97', viability: '90', germination: '83', pricePerKg: '17,3' }),
      entry({ id: 'b', weightPerHectare: '4', purityPoint: '97', viability: '90', germination: '83', pricePerKg: '17,3' }),
      'pt',
    )
    const cost = find(m, 'costPerThousandPlants')
    expect(cost.winner).toBeNull()
    expect(cost.deltaPercent).toBeNull()
    expect(find(m, 'efficiencyIndex').winner).toBeNull()
  })

  it('treats a difference below the displayed 0,05% as a tie and 0,1% as a win', () => {
    const tied = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30,01' }),
      'pt',
    )
    expect(find(tied, 'costPerHectare').winner).toBeNull()

    const decided = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30,1' }),
      'pt',
    )
    expect(find(decided, 'costPerHectare').winner).toBe('a')
  })

  it('lets a tied metric cast no vote in the verdict', () => {
    // Custo e eficiência empatam no ruído; só o estande tem diferença real, e decide sozinho.
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', purityPoint: '97', viability: '90', germination: '83', pricePerKg: '17,3' }),
      entry({ id: 'b', weightPerHectare: '3', purityPoint: '97', viability: '90', germination: '83', pricePerKg: '17,3' }),
      'pt',
    )
    expect(find(m, 'costPerThousandPlants').winner).toBeNull()
    expect(find(m, 'efficiencyIndex').winner).toBeNull()
    expect(find(m, 'plantsPerHectare').winner).toBe('a')
    expect(m.overallWinner).toBe('a')
  })

  it('declares no overall winner when every voting metric ties', () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30' }),
      'pt',
    )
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
    // custo/ha R$ 120 contra R$ 60; plantas/ha 400 000 contra 200 000.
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
    // a custa R$ 0,30 por 1 000 plantas; b, R$ 0,60, então b precisa chegar a R$ 60/ha para empatar.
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
    // Os dois dão R$ 0,30 por 1 000 plantas: não há ponto de equilíbrio.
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
  // result.pms é um número formatado em JS: "2.345" é 2,345 g, não 2345.
  it('reads a three-decimal pms as a fraction', () => {
    const a = entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' })
    a.result = { ...a.result, pms: '2.5' }
    const b = entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30' })
    b.result = { ...b.result, pms: '2.345' }

    const pvs = find(computeComparisonMetrics(a, b, 'pt'), 'pvsPerM2')

    expect(pvs.b).toBeCloseTo(400 / 2.345, 6)
  })
})
