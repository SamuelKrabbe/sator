import type { DictKey } from '@/i18n'
import type { ComparisonEntry } from '@/features/calculator'
import type { ComparisonMetrics, Indicator, IndicatorKey } from './comparisonMetrics'
import type { EntryLabel } from './entryLabel'

type Translate = (key: DictKey, params?: Record<string, string | number>) => string
type FormatIndicator = (key: IndicatorKey, value: number) => string
type FormatPercent = (value: number) => string

// One template per sentence: fragments concatenated in Portuguese clause order do
// not survive translation.
export function buildComparisonReport(
  metrics: ComparisonMetrics,
  a: ComparisonEntry,
  b: ComparisonEntry,
  t: Translate,
  format: FormatIndicator,
  formatPercent: FormatPercent,
  labels: Record<string, EntryLabel>,
): string[] {
  const conclusion = t('comparison.reportConclusion')
  if (metrics.overallWinner === null) {
    return [t('comparison.reportTie'), conclusion]
  }

  const winnerIsA = metrics.overallWinner === 'a'
  const winner = winnerIsA ? a : b
  const loser = winnerIsA ? b : a
  const pick = (key: IndicatorKey) => metrics.indicators.find((i) => i.key === key)
  const sideOf = (indicator: Indicator, wantWinner: boolean) =>
    winnerIsA === wantWinner ? indicator.a : indicator.b

  const paragraphs = [t('comparison.reportLead', { winner: labels[winner.id].short })]

  const plants = pick('plantsPerHectare')
  if (plants && plants.deltaPercent !== null) {
    paragraphs.push(
      t('comparison.reportStand', {
        plants: format('plantsPerHectare', Math.abs(plants.a - plants.b)),
        loser: labels[loser.id].short,
        // Not format('plantsAdvantage', ...): that key formats a plant count, so
        // a 12,3% advantage was reading as "12%" beside the card's "12,3%".
        percent: formatPercent(plants.deltaPercent),
      }),
    )
  }

  const cost = pick('costPerThousandPlants')
  if (cost && cost.winner !== null) {
    paragraphs.push(
      t('comparison.reportCost', {
        winnerCost: format('costPerThousandPlants', sideOf(cost, true)),
        loserCost: format('costPerThousandPlants', sideOf(cost, false)),
      }),
    )
  }

  // The objection this answers is "the other one is cheaper", so it belongs
  // only when the agronomic winner really is the pricier hectare.
  const perHectare = pick('costPerHectare')
  if (perHectare && perHectare.winner !== null && perHectare.winner !== metrics.overallWinner) {
    paragraphs.push(
      t('comparison.reportPremium', {
        winnerInvestment: format('costPerHectare', sideOf(perHectare, true)),
        loserInvestment: format('costPerHectare', sideOf(perHectare, false)),
      }),
    )
  }

  paragraphs.push(conclusion)
  return paragraphs
}
