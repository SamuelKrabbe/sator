import { useState } from 'react'
import { Box, Flex, Stack, Text } from '@chakra-ui/react'
import { MdArrowDownward, MdArrowUpward } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { formatCurrency, toLocaleFormat } from '@/utils/formatting'
import { parseNumber } from '@/utils/numbers'
import { projectOverArea, type ComparisonMetrics, type IndicatorKey } from '../utils/comparisonMetrics'
import { entryLabel } from '../utils/entryLabel'
import { INDICATOR_LABEL_KEY, formatIndicator } from '../utils/comparisonFormat'
import { NumericField } from './NumericField'
import type { ComparisonEntry } from '@/features/calculator'

interface ComparisonVerdictProps {
    metrics: ComparisonMetrics
    a: ComparisonEntry
    b: ComparisonEntry
}

// Benefit first: money per outcome, then the stand it buys, then the seed
// figure that explains both. PVS is the mechanism, not the argument.
const HERO_KEYS: IndicatorKey[] = ['costPerThousandPlants', 'plantsPerHectare', 'pvsPerM2']

export function ComparisonVerdict({ metrics, a, b }: ComparisonVerdictProps) {
    const { t, language, locale } = useLanguage()
    // Seeded once from whichever entry (A, then B) already carries an area
    // typed on the calculator — an initial value only, so a later edit here
    // is never clobbered when the entries change identity (e.g. one is
    // removed and replaced).
    const [areaInput, setAreaInput] = useState(() => a.areaHa || b.areaHa || '')

    const winner = metrics.overallWinner === 'a' ? a : metrics.overallWinner === 'b' ? b : null
    const projection = projectOverArea(metrics, parseNumber(areaInput))

    return (
        <Stack gap={4} p={4} borderRadius="surface" bg="surfaceContainer.low">
            <Text textStyle="pageTitle" color="text">
                {winner
                    ? t('comparison.verdictWinner', { cultivar: entryLabel(winner, t) })
                    : t('comparison.verdictTie')}
            </Text>

            <Flex gap={4} wrap="wrap">
                {HERO_KEYS.map((key) => {
                    const indicator = metrics.indicators.find((i) => i.key === key)
                    if (!indicator || indicator.deltaPercent === null) return null

                    const Arrow = indicator.higherIsBetter ? MdArrowUpward : MdArrowDownward
                    const winningEntry = indicator.winner === 'a' ? a : b
                    const winningValue = indicator.winner === 'a' ? indicator.a : indicator.b

                    return (
                        <Stack key={key} data-testid={`hero-${key}`} gap={0} minW="140px">
                            <Flex align="center" gap={1}>
                                <Arrow size={16} />
                                <Text textStyle="metric" color="text" fontVariantNumeric="tabular-nums">
                                    {toLocaleFormat(indicator.deltaPercent, locale, 0, 1)}%
                                </Text>
                            </Flex>
                            <Text textStyle="label" color="muted">
                                {t(INDICATOR_LABEL_KEY[key])}
                            </Text>
                            <Text textStyle="bodySm" color="muted" fontVariantNumeric="tabular-nums">
                                {formatIndicator(key, winningValue, language, locale)}
                            </Text>
                            {/* A hero can be won by the entry that loses overall, so the
                                headline's name is not enough to attribute it. */}
                            <Text textStyle="label" color="muted" translate="no">
                                {entryLabel(winningEntry, t)}
                            </Text>
                        </Stack>
                    )
                })}
            </Flex>

            <Box maxW="240px">
                <NumericField
                    testId="comparison-area"
                    label={t('calculator.areaLabel')}
                    placeholder={t('calculator.valuePlaceholder')}
                    value={areaInput}
                    onChange={setAreaInput}
                    unit="ha"
                    onEnter="blur"
                />
            </Box>

            {projection && projection.cheaperSide && projection.morePlantsSide && (
                <Text data-testid="area-projection" textStyle="body" color="text">
                    {t('comparison.areaProjection', {
                        area: toLocaleFormat(projection.areaHa, locale, 0, 1),
                        money: formatCurrency(projection.investmentDifference, language),
                        cheaper: entryLabel(projection.cheaperSide === 'a' ? a : b, t),
                        plants: toLocaleFormat(projection.plantsDifference, locale, 0, 0),
                        stronger: entryLabel(projection.morePlantsSide === 'a' ? a : b, t),
                    })}
                </Text>
            )}
        </Stack>
    )
}
