import { parseCalculatedNumber, parseNumber } from '@/utils/numbers'
import type { ComparisonEntry } from '@/features/calculator'
import type { Language } from '@/i18n'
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

// The verdict rests on stand per hectare and its cost. Advantage rows restate the
// same two numbers, so they stay out of the tally.
const VERDICT_KEYS: IndicatorKey[] = ['plantsPerHectare', 'costPerThousandPlants', 'efficiencyIndex']

const usable = (n: number) => Number.isFinite(n) && n > 0

// Below this a delta reads "0,0%" on screen: a win nobody can see, which float noise
// from the same ratio computed two ways would otherwise crown.
const TIE_DELTA_PERCENT = 0.05

function indicator(key: IndicatorKey, a: number, b: number, higherIsBetter: boolean): Indicator {
  const noWinner = { key, a, b, winner: null, deltaPercent: null, higherIsBetter }
  if (!usable(a) || !usable(b)) return noWinner

  const [high, low] = a > b ? [a, b] : [b, a]

  // Both read as the winner's advantage over the loser, but a cost advantage is
  // a saving off the higher price — no purchase is ever 488% cheaper.
  const deltaPercent = higherIsBetter
    ? ((high - low) / low) * 100
    : ((high - low) / high) * 100
  if (deltaPercent < TIE_DELTA_PERCENT) return noWinner

  const aWins = higherIsBetter ? a > b : a < b
  return {
    key,
    a,
    b,
    winner: aWins ? 'a' : 'b',
    deltaPercent,
    higherIsBetter,
  }
}

// A stored snapshot can predate a field and must not throw in render: an unusable
// PMS yields NaN, which every indicator reports as no winner.
function rawOf(entry: ComparisonEntry, language: Language): RawResult {
  const pms = parseCalculatedNumber(entry.result?.pms)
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
  return computeRawResults(entry.form, pms, language)
}

export function computeComparisonMetrics(a: ComparisonEntry, b: ComparisonEntry, language: Language): ComparisonMetrics {
  const rawA = rawOf(a, language)
  const rawB = rawOf(b, language)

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

  // Per-m2 figures ignore line spacing, so methods stay comparable; per-metre ones
  // exist only when both sides are inline.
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

// Money on the buyer's farm, not percentages. Multiplied from the same deltas, so
// the projection cannot disagree with the table.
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
  language: Language,
): { side: Winner; price: number } | null {
  const metrics = computeComparisonMetrics(a, b, language)
  const cost = metrics.indicators.find((i) => i.key === 'costPerThousandPlants')
  const plants = metrics.indicators.find((i) => i.key === 'plantsPerHectare')
  if (!cost || !plants || cost.winner === null) return null

  const loser = cost.winner === 'a' ? 'b' : 'a'
  const winningCostPerThousand = cost.winner === 'a' ? cost.a : cost.b
  const loserPlantsHa = loser === 'a' ? plants.a : plants.b
  const loserWeight = parseNumber((loser === 'a' ? a : b).form?.weightPerHectare ?? '', language)
  if (!usable(winningCostPerThousand) || !usable(loserPlantsHa) || !usable(loserWeight)) return null

  const price = (winningCostPerThousand * (loserPlantsHa / 1000)) / loserWeight
  if (!usable(price)) return null

  return { side: loser, price }
}
