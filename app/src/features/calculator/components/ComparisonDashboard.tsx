import { Box, Flex, Stack, Text, useBreakpointValue } from '@chakra-ui/react'
import { MdArrowDownward, MdArrowUpward } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { formatCurrency, formatDeltaPercent } from '@/utils/formatting'
import { breakEvenPricePerKg, type ComparisonMetrics, type Indicator } from '../utils/comparisonMetrics'
import type { EntryLabel } from '../utils/entryLabel'
import { INDICATOR_LABEL_KEY, formatIndicator, rowScale } from '../utils/comparisonFormat'
import type { ComparisonEntry } from '@/features/calculator'
import { ComparisonTable } from './ComparisonTable'

interface ComparisonDashboardProps {
    metrics: ComparisonMetrics
    a: ComparisonEntry
    b: ComparisonEntry
    labels: Record<string, EntryLabel>
}

export function ComparisonDashboard({ metrics, a, b, labels }: ComparisonDashboardProps) {
    const { t, language, locale } = useLanguage()
    const isWide = useBreakpointValue({ base: false, lg: true }, { ssr: false }) ?? false
    const breakEven = breakEvenPricePerKg(a, b, language)
    // Cai no nome puro: um mapa de rótulos que ainda não alcançou um par novo
    // não pode apagar os indicadores.
    const nameOf = (entry: ComparisonEntry) => labels[entry.id]?.short ?? entry.cultivarName

    // As linhas de vantagem repetem PVS/m² e plantas/m² ao pé da letra; o tom de vencedor
    // já carrega a vantagem nessas linhas.
    const rows = metrics.indicators
        .filter((i) => i.key !== 'pvsAdvantage' && i.key !== 'plantsAdvantage')
        .map((indicator) => ({
            indicator,
            label: t(INDICATOR_LABEL_KEY[indicator.key]),
            format: (value: number) =>
                formatIndicator(indicator.key, value, language, locale, rowScale(indicator.a, indicator.b)),
            footnote:
                indicator.key === 'costPerThousandPlants' && breakEven
                    ? t('comparison.breakEvenNote', {
                          cultivar: nameOf(breakEven.side === 'a' ? a : b),
                          price: formatCurrency(breakEven.price, language),
                      })
                    : null,
        }))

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

            {isWide ? (
                <ComparisonTable
                    label={t('comparison.indicatorsTitle')}
                    nameA={nameOf(a)}
                    nameB={nameOf(b)}
                    rows={rows.map(({ indicator, label, format, footnote }) => ({
                        key: indicator.key,
                        testId: `indicator-${indicator.key}`,
                        label,
                        footnote,
                        winner: indicator.winner === 'a' || indicator.winner === 'b' ? indicator.winner : null,
                        a: <TableValue indicator={indicator} side="a" value={format(indicator.a)} />,
                        b: <TableValue indicator={indicator} side="b" value={format(indicator.b)} />,
                    }))}
                />
            ) : (
                <Stack gap={3}>
                    {rows.map(({ indicator, label, format, footnote }) => (
                        <IndicatorRow
                            key={indicator.key}
                            indicator={indicator}
                            label={label}
                            nameA={nameOf(a)}
                            nameB={nameOf(b)}
                            format={format}
                            footnote={footnote}
                        />
                    ))}
                </Stack>
            )}
        </Stack>
    )
}

function IndicatorRow({
    indicator,
    label,
    nameA,
    nameB,
    format,
    footnote,
}: {
    indicator: Indicator
    label: string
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
                    indicator={indicator}
                />
                <IndicatorValue
                    name={nameB}
                    value={format(indicator.b)}
                    isWinner={indicator.winner === 'b'}
                    indicator={indicator}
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

// Só o vencedor é marcado: as duas entradas podem ser cultivares Sator, e a seta
// carrega o sinal onde o tom não carrega.
function IndicatorValue({
    name,
    value,
    isWinner,
    indicator,
}: {
    name: string
    value: string
    isWinner: boolean
    indicator: Indicator
}) {
    return (
        <Box
            flex="1"
            minW={0}
            p={3}
            borderRadius="control"
            // Não surfaceContainer.low: no dark ele é o próprio fundo da página e o card perdedor sumia.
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
            {isWinner && (
                <Box mt={1}>
                    <WinnerDelta indicator={indicator} />
                </Box>
            )}
        </Box>
    )
}

function TableValue({ indicator, side, value }: { indicator: Indicator; side: 'a' | 'b'; value: string }) {
    return (
        <Flex align="center" justify="space-between" wrap="wrap" columnGap={3} rowGap={1}>
            <span>{value}</span>
            {indicator.winner === side && <WinnerDelta indicator={indicator} />}
        </Flex>
    )
}

function WinnerDelta({ indicator }: { indicator: Indicator }) {
    const { t, locale } = useLanguage()
    if (indicator.deltaPercent === null) return null
    const Arrow = indicator.higherIsBetter ? MdArrowUpward : MdArrowDownward

    return (
        <Flex align="center" gap={1}>
            <Arrow size={14} />
            <Text textStyle="label">
                {formatDeltaPercent(indicator.deltaPercent, locale)} {t('comparison.betterLabel')}
            </Text>
        </Flex>
    )
}
