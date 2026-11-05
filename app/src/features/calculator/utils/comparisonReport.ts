import type { DictKey } from '@/i18n'
import type { ComparisonEntry } from '@/features/calculator'
import type { ComparisonMetrics, Indicator, IndicatorKey } from './comparisonMetrics'
import type { EntryLabel } from './entryLabel'

type Translate = (key: DictKey, params?: Record<string, string | number>) => string
type FormatIndicator = (key: IndicatorKey, value: number) => string
type FormatPercent = (value: number) => string

/**
 * Um template por frase: fragmentos concatenados na ordem das orações em português
 * não sobrevivem à tradução.
 */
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
        // Não format('plantsAdvantage', ...): essa chave formata contagem de plantas, então uma
        // vantagem de 12,3% aparecia como "12%" ao lado do "12,3%" do card.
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

  // A objeção respondida é "o outro é mais barato", então só cabe quando o vencedor
  // agronômico é de fato o hectare mais caro.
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
