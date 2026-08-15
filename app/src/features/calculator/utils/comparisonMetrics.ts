import { parseNumber } from '@/utils/numbers'
import type { ComparisonEntry } from '@/features/calculator'
import { computeRawResults, type RawResult } from './spvCalculations'

export type Winner = 'a' | 'b' | null

export type IndicatorKey =
  | 'costPerHectare'
  | 'pvsPerM2'
  | 'plantsPerM2'
  | 'plantsPerHectare'
  | 'costPerThousandPlants'
  | 'efficiencyIndex'
  | 'pvsAdvantage'
  | 'plantsAdvantage'
  | 'pvsPerLinearM'
  | 'plantsPerLinearM'

export interface Indicator {
  key: IndicatorKey
  a: number
  b: number
  winner: Winner
  /** Magnitude of the winner's advantage, in percent. */
  deltaPercent: number | null
  higherIsBetter: boolean
}

export interface ComparisonMetrics {
  indicators: Indicator[]
  plantsPerHectareDifference: number | null
  overallWinner: Winner
  basis: 'm2' | 'm2+linear'
  /** True only when the two entries used different plantation methods. */
  methodsDiffer: boolean
}

// The indicators a verdict is decided on: how much stand the hectare gets and
// what that stand costs. The advantage rows restate the same two numbers and
// would double-count, so they take no part in the tally.
const VERDICT_KEYS: IndicatorKey[] = ['plantsPerHectare', 'costPerThousandPlants', 'efficiencyIndex']

const usable = (n: number) => Number.isFinite(n) && n > 0

function indicator(key: IndicatorKey, a: number, b: number, higherIsBetter: boolean): Indicator {
  if (!usable(a) || !usable(b) || a === b) {
    return { key, a, b, winner: null, deltaPercent: null, higherIsBetter }
  }

  const aWins = higherIsBetter ? a > b : a < b
  const [high, low] = a > b ? [a, b] : [b, a]

  return {
    key,
    a,
    b,
    winner: aWins ? 'a' : 'b',
    deltaPercent: ((high - low) / low) * 100,
    higherIsBetter,
  }
}

// A stored snapshot predates any field added since it was written, and a
// corrupt one must not throw inside a render — an unusable PMS yields NaN
// figures, which every indicator then reports as "no winner".
function rawOf(entry: ComparisonEntry): RawResult {
  const pms = parseNumber(entry.result?.pms ?? '')
  if (!usable(pms)) {
    return {
      pureAndViableSeedsPerM2: NaN,
      pureAndViableSeedsPerLinearM: NaN,
      establishedPlantsPerM2: NaN,
      establishedPlantsPerLinearM: NaN,
      investmentPerHectare: NaN,
      pms: NaN,
    }
  }
  return computeRawResults(entry.form, pms)
}

export function computeComparisonMetrics(a: ComparisonEntry, b: ComparisonEntry): ComparisonMetrics {
  const rawA = rawOf(a)
  const rawB = rawOf(b)

  const plantsHaA = rawA.establishedPlantsPerM2 * 10000
  const plantsHaB = rawB.establishedPlantsPerM2 * 10000
  const costPerThousandA = rawA.investmentPerHectare / (plantsHaA / 1000)
  const costPerThousandB = rawB.investmentPerHectare / (plantsHaB / 1000)

  const indicators: Indicator[] = [
    indicator('costPerHectare', rawA.investmentPerHectare, rawB.investmentPerHectare, false),
    indicator('pvsPerM2', rawA.pureAndViableSeedsPerM2, rawB.pureAndViableSeedsPerM2, true),
    indicator('plantsPerM2', rawA.establishedPlantsPerM2, rawB.establishedPlantsPerM2, true),
    indicator('plantsPerHectare', plantsHaA, plantsHaB, true),
    indicator('costPerThousandPlants', costPerThousandA, costPerThousandB, false),
    indicator(
      'efficiencyIndex',
      plantsHaA / rawA.investmentPerHectare,
      plantsHaB / rawB.investmentPerHectare,
      true,
    ),
    indicator('pvsAdvantage', rawA.pureAndViableSeedsPerM2, rawB.pureAndViableSeedsPerM2, true),
    indicator('plantsAdvantage', rawA.establishedPlantsPerM2, rawB.establishedPlantsPerM2, true),
  ]

  // The per-m² figures never read plantationLineSpacing, so broadcast and
  // inline stay comparable there. The per-linear-metre ones are meaningless
  // across methods, so they exist only when both sides are inline.
  const bothInline = a.form?.plantationMethod === 'inline' && b.form?.plantationMethod === 'inline'
  if (bothInline) {
    indicators.push(
      indicator('pvsPerLinearM', rawA.pureAndViableSeedsPerLinearM, rawB.pureAndViableSeedsPerLinearM, true),
      indicator('plantsPerLinearM', rawA.establishedPlantsPerLinearM, rawB.establishedPlantsPerLinearM, true),
    )
  }

  const votes = indicators.filter((i) => VERDICT_KEYS.includes(i.key) && i.winner !== null)
  const forA = votes.filter((i) => i.winner === 'a').length
  const forB = votes.length - forA

  return {
    indicators,
    plantsPerHectareDifference:
      usable(plantsHaA) && usable(plantsHaB) ? Math.abs(plantsHaA - plantsHaB) : null,
    overallWinner: forA === forB ? null : forA > forB ? 'a' : 'b',
    basis: bothInline ? 'm2+linear' : 'm2',
    methodsDiffer: a.form?.plantationMethod !== b.form?.plantationMethod,
  }
}

export interface AreaProjection {
  areaHa: number
  investmentDifference: number
  plantsDifference: number
  cheaperSide: Winner
  morePlantsSide: Winner
}

// Percentages do not close a sale; money on the buyer's own farm does. Both
// figures are the per-hectare deltas already in `indicators`, multiplied — no
// second code path, so the projection can never disagree with the table.
export function projectOverArea(metrics: ComparisonMetrics, areaHa: number): AreaProjection | null {
  if (!usable(areaHa)) return null

  const cost = metrics.indicators.find((i) => i.key === 'costPerHectare')
  const plants = metrics.indicators.find((i) => i.key === 'plantsPerHectare')
  if (!cost || !plants) return null
  if (!usable(cost.a) || !usable(cost.b) || !usable(plants.a) || !usable(plants.b)) return null

  return {
    areaHa,
    investmentDifference: Math.abs(cost.a - cost.b) * areaHa,
    plantsDifference: Math.abs(plants.a - plants.b) * areaHa,
    cheaperSide: cost.winner,
    morePlantsSide: plants.winner,
  }
}

// The price per kg at which the side that lost on cost per 1 000 established
// plants would tie — the arithmetic answer to "but the other one is cheaper".
export function breakEvenPricePerKg(
  a: ComparisonEntry,
  b: ComparisonEntry,
): { side: Winner; price: number } | null {
  const metrics = computeComparisonMetrics(a, b)
  const cost = metrics.indicators.find((i) => i.key === 'costPerThousandPlants')
  const plants = metrics.indicators.find((i) => i.key === 'plantsPerHectare')
  if (!cost || !plants || cost.winner === null) return null

  const loser = cost.winner === 'a' ? 'b' : 'a'
  const winningCostPerThousand = cost.winner === 'a' ? cost.a : cost.b
  const loserPlantsHa = loser === 'a' ? plants.a : plants.b
  const loserWeight = parseNumber((loser === 'a' ? a : b).form?.weightPerHectare ?? '')
  if (!usable(winningCostPerThousand) || !usable(loserPlantsHa) || !usable(loserWeight)) return null

  const price = (winningCostPerThousand * (loserPlantsHa / 1000)) / loserWeight
  if (!usable(price)) return null

  return { side: loser, price }
}
