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
  }
}
