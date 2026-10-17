import { Box, Flex, Stack, Text } from '@chakra-ui/react'
import { MdArrowDownward, MdArrowUpward } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { formatCurrency, formatDeltaPercent } from '@/utils/formatting'
import { breakEvenPricePerKg, type ComparisonMetrics, type Indicator } from '../utils/comparisonMetrics'
import type { EntryLabel } from '../utils/entryLabel'
import { INDICATOR_LABEL_KEY, formatIndicator, rowScale } from '../utils/comparisonFormat'
import type { ComparisonEntry } from '@/features/calculator'

interface ComparisonDashboardProps {
    metrics: ComparisonMetrics
    a: ComparisonEntry
    b: ComparisonEntry
    labels: Record<string, EntryLabel>
}

export function ComparisonDashboard({ metrics, a, b, labels }: ComparisonDashboardProps) {
    const { t, language, locale } = useLanguage()
    const breakEven = breakEvenPricePerKg(a, b, language)
    // Falls back to the bare name: a labels map that has not caught up with a
    // new pair must not blank the indicators.
    const nameOf = (entry: ComparisonEntry) => labels[entry.id]?.short ?? entry.cultivarName

    return (
        <Stack gap={4}>
            <Text textStyle="sectionTitle" color="text">
                {t('comparison.indicatorsTitle')}
            </Text>

            {metrics.methodsDiffer && (
                <Text textStyle="bodySm" color="muted">
                    {t('comparison.basisNote')}
                </Text>
            )}

            <Stack gap={3}>
                {/* The advantage rows restate PVS/m² and plants/m² verbatim; the
                    winner tint already carries the advantage on those rows. */}
                {metrics.indicators
                    .filter((i) => i.key !== 'pvsAdvantage' && i.key !== 'plantsAdvantage')
                    .map((indicator) => (
                    <IndicatorRow
                        key={indicator.key}
                        indicator={indicator}
                        label={t(INDICATOR_LABEL_KEY[indicator.key])}
                        better={t('comparison.betterLabel')}
                        nameA={nameOf(a)}
                        nameB={nameOf(b)}
                        format={(value: number) =>
                            formatIndicator(indicator.key, value, language, locale, rowScale(indicator.a, indicator.b))
                        }
                        footnote={
                            indicator.key === 'costPerThousandPlants' && breakEven
                                ? t('comparison.breakEvenNote', {
                                      cultivar: nameOf(breakEven.side === 'a' ? a : b),
                                      price: formatCurrency(breakEven.price, language),
                                  })
                                : null
                        }
                    />
                    ))}
            </Stack>
        </Stack>
    )
}

function IndicatorRow({
    indicator,
    label,
    better,
    nameA,
    nameB,
    format,
    footnote,
}: {
    indicator: Indicator
    label: string
    better: string
    nameA: string
    nameB: string
    format: (value: number) => string
    footnote: string | null
}) {
    return (
        <Box data-testid={`indicator-${indicator.key}`}>
            <Text textStyle="label" color="muted" mb={2}>
                {label}
            </Text>
            <Flex gap={2}>
                <IndicatorValue
                    name={nameA}
                    value={format(indicator.a)}
                    isWinner={indicator.winner === 'a'}
                    delta={indicator.deltaPercent}
                    higherIsBetter={indicator.higherIsBetter}
                    better={better}
                />
                <IndicatorValue
                    name={nameB}
                    value={format(indicator.b)}
                    isWinner={indicator.winner === 'b'}
                    delta={indicator.deltaPercent}
                    higherIsBetter={indicator.higherIsBetter}
                    better={better}
                />
            </Flex>
            {footnote && (
                <Text textStyle="bodySm" color="muted" mt={2}>
                    {footnote}
                </Text>
            )}
        </Box>
    )
}

// Only the winner is marked: both entries can be Sator cultivars, and the arrow
// carries the signal where tint cannot.
function IndicatorValue({
    name,
    value,
    isWinner,
    delta,
    higherIsBetter,
    better,
}: {
    name: string
    value: string
    isWinner: boolean
    delta: number | null
    higherIsBetter: boolean
    better: string
}) {
    const { locale } = useLanguage()
    const Arrow = higherIsBetter ? MdArrowUpward : MdArrowDownward

    return (
        <Box
            flex="1"
            minW={0}
            p={3}
            borderRadius="control"
            // Not surfaceContainer.low: in dark it is the page bg itself, and the loser's card vanished.
            bg={isWinner ? 'successContainer' : 'surfaceContainer'}
            color={isWinner ? 'onSuccessContainer' : 'text'}
            data-winner={isWinner ? 'true' : undefined}
        >
            <Text
                textStyle="label"
                color={isWinner ? 'onSuccessContainer' : 'muted'}
                mb={1}
                lineClamp={2}
                translate="no"
            >
                {name}
            </Text>
            <Text textStyle="body" fontVariantNumeric="tabular-nums">
                {value}
            </Text>
            {isWinner && delta !== null && (
                <Flex align="center" gap={1} mt={1}>
                    <Arrow size={14} />
                    <Text textStyle="label">
                        {formatDeltaPercent(delta, locale)} {better}
                    </Text>
                </Flex>
            )}
        </Box>
    )
}
