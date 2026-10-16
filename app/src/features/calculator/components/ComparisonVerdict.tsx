import { useState } from 'react'
import { Box, Flex, Stack, Text } from '@chakra-ui/react'
import { MdArrowDownward, MdArrowUpward } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { formatCount, formatCurrency, formatDeltaPercent, toLocaleFormat } from '@/utils/formatting'
import { parseNumber } from '@/utils/numbers'
import { projectOverArea, type ComparisonMetrics, type IndicatorKey } from '../utils/comparisonMetrics'
import type { EntryLabel } from '../utils/entryLabel'
import { INDICATOR_LABEL_KEY, formatIndicator, rowScale } from '../utils/comparisonFormat'
import { NumericField } from './NumericField'
import type { ComparisonEntry } from '@/features/calculator'

interface ComparisonVerdictProps {
    metrics: ComparisonMetrics
    a: ComparisonEntry
    b: ComparisonEntry
    labels: Record<string, EntryLabel>
}

// Benefit first: money per outcome, then the stand it buys, then the seed
// figure that explains both. PVS is the mechanism, not the argument.
const HERO_KEYS: IndicatorKey[] = ['costPerThousandPlants', 'plantsPerHectare', 'pvsPerM2']

export function ComparisonVerdict({ metrics, a, b, labels }: ComparisonVerdictProps) {
    const { t, language, locale } = useLanguage()
    // Seeded once from whichever entry carries a typed area, so a later edit here
    // survives the entries changing identity.
    const [areaInput, setAreaInput] = useState(() => a.areaHa || b.areaHa || '')

    // Falls back to the bare name: a labels map that has not caught up with a
    // new pair must not blank the verdict.
    const nameOf = (entry: ComparisonEntry) => labels[entry.id]?.short ?? entry.cultivarName
    const winner = metrics.overallWinner === 'a' ? a : metrics.overallWinner === 'b' ? b : null
    const projection = projectOverArea(metrics, parseNumber(areaInput, language))

    return (
        <Stack gap={4} p={4} borderRadius="surface" bg="surfaceContainer.low">
            <Text textStyle="pageTitle" color="text">
                {winner
                    ? t('comparison.verdictWinner', { cultivar: nameOf(winner) })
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
                                    {formatDeltaPercent(indicator.deltaPercent, locale)}
                                </Text>
                            </Flex>
                            <Text textStyle="label" color="muted">
                                {t(INDICATOR_LABEL_KEY[key])}
                            </Text>
                            <Text textStyle="bodySm" color="muted" fontVariantNumeric="tabular-nums">
                                {formatIndicator(key, winningValue, language, locale, rowScale(indicator.a, indicator.b))}
                            </Text>
                            {/* A hero can be won by the entry that loses overall, so the
                                headline's name is not enough to attribute it. */}
                            <Text textStyle="label" color="muted" translate="no">
                                {nameOf(winningEntry)}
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
                        cheaper: nameOf(projection.cheaperSide === 'a' ? a : b),
                        plants: formatCount(projection.plantsDifference, locale),
                        stronger: nameOf(projection.morePlantsSide === 'a' ? a : b),
                    })}
                </Text>
            )}
        </Stack>
    )
}
