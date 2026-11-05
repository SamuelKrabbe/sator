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
  /** Magnitude da vantagem do vencedor, em porcentagem. */
  deltaPercent: number | null
  higherIsBetter: boolean
}

export interface ComparisonMetrics {
  indicators: Indicator[]
  plantsPerHectareDifference: number | null
  overallWinner: Winner
  basis: 'm2' | 'm2+linear'
  /** Verdadeiro só quando as duas entradas usaram métodos de plantio diferentes. */
  methodsDiffer: boolean
}

// O veredito se apoia no estande por hectare e no custo dele. As linhas de vantagem
// repetem esses dois números, então ficam fora da contagem.
const VERDICT_KEYS: IndicatorKey[] = ['plantsPerHectare', 'costPerThousandPlants', 'efficiencyIndex']

const usable = (n: number) => Number.isFinite(n) && n > 0

// Abaixo disto o delta aparece como "0,0%": uma vitória invisível, que o ruído de float
// da mesma razão calculada de dois jeitos coroaria.
const TIE_DELTA_PERCENT = 0.05

function indicator(key: IndicatorKey, a: number, b: number, higherIsBetter: boolean): Indicator {
  const noWinner = { key, a, b, winner: null, deltaPercent: null, higherIsBetter }
  if (!usable(a) || !usable(b)) return noWinner

  const [high, low] = a > b ? [a, b] : [b, a]

  // Ambos leem como a vantagem do vencedor sobre o perdedor, mas vantagem de custo é
  // economia sobre o preço maior: nenhuma compra sai 488% mais barata.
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

// Um snapshot guardado pode ser anterior a um campo e não pode lançar no render: um PMS
// inutilizável dá NaN, que todo indicador reporta como sem vencedor.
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

  // Valores por m² ignoram o espaçamento entre linhas, então os métodos seguem comparáveis;
  // os por metro só existem quando os dois lados são em linha.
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

/**
 * Dinheiro na fazenda do comprador, não porcentagens. Multiplicado dos mesmos deltas,
 * então a projeção não pode discordar da tabela.
 */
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

/**
 * O preço por kg em que o lado que perdeu no custo por 1 000 plantas estabelecidas
 * empataria: a resposta aritmética a "mas o outro é mais barato".
 */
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
