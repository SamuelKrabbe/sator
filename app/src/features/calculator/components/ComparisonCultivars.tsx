import { Box, Flex, Stack, Text, useBreakpointValue } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'
import { useCachedCultivarDetails, useCultivars } from '@/features/cultivars'
import { glanceRows, sourceLine } from '@/features/cultivars/components/detailsDisplay'
import type { ComparisonEntry } from '@/features/calculator'
import type { EntryLabel } from '../utils/entryLabel'
import { ComparisonTable } from './ComparisonTable'

interface ComparisonCultivarsProps {
    a: ComparisonEntry
    b: ComparisonEntry
    labels: Record<string, EntryLabel>
}

/**
 * Contexto para os números acima, não parte do argumento: não marca vencedor, pois
 * tolerância maior não é melhor para toda fazenda.
 */
export function ComparisonCultivars({ a, b, labels }: ComparisonCultivarsProps) {
    const { t, locale } = useLanguage()
    const isWide = useBreakpointValue({ base: false, lg: true }, { ssr: false }) ?? false
    const { cultivars } = useCultivars()
    const idOf = (entry: ComparisonEntry) => cultivars.find((c) => c.name === entry.cultivarName)?.id
    const detailsA = useCachedCultivarDetails(idOf(a))
    const detailsB = useCachedCultivarDetails(idOf(b))

    // Dois lotes do mesmo cultivar diferem na semente, não na planta.
    if (a.cultivarName === b.cultivarName) return null

    const rowsA = glanceRows(detailsA, t)
    const rowsB = glanceRows(detailsB, t)
    const rows = rowsA
        .map((row, i) => ({ key: row.key, label: row.label, a: row.value, b: rowsB[i].value }))
        .filter((row) => row.a != null || row.b != null)
    if (rows.length === 0) return null

    const sources = [...new Set([detailsA, detailsB].map((d) => (d ? sourceLine(d, locale, t) : null)).filter(Boolean))]
    const nameOf = (entry: ComparisonEntry) => labels[entry.id]?.short ?? entry.cultivarName

    return (
        <Stack as="section" aria-label={t('comparison.cultivarsTitle')} gap={4}>
            <Text textStyle="sectionTitle" color="text">
                {t('comparison.cultivarsTitle')}
            </Text>
            {isWide ? (
                <ComparisonTable
                    label={t('comparison.cultivarsTitle')}
                    nameA={nameOf(a)}
                    nameB={nameOf(b)}
                    rows={rows.map((row) => ({
                        key: row.key,
                        testId: `cultivar-row-${row.key}`,
                        label: row.label,
                        a: row.a ?? '—',
                        b: row.b ?? '—',
                    }))}
                />
            ) : (
                <Stack gap={3}>
                    {rows.map((row) => (
                        <Box key={row.key} data-testid={`cultivar-row-${row.key}`}>
                            <Text textStyle="label" color="muted" mb={2}>
                                {row.label}
                            </Text>
                            <Flex gap={2}>
                                <GlanceValue name={nameOf(a)} value={row.a} />
                                <GlanceValue name={nameOf(b)} value={row.b} />
                            </Flex>
                        </Box>
                    ))}
                </Stack>
            )}
            {sources.map((line) => (
                <Text key={line} textStyle="bodySm" color="muted">
                    {line}
                </Text>
            ))}
        </Stack>
    )
}

function GlanceValue({ name, value }: { name: string; value: string | null }) {
    return (
        <Box flex="1" minW={0} p={3} borderRadius="control" bg="surfaceContainer" color="text">
            <Text textStyle="label" color="muted" mb={1} lineClamp={2} translate="no">
                {name}
            </Text>
            <Text textStyle="body" color={value ? 'text' : 'muted'}>
                {value ?? '—'}
            </Text>
        </Box>
    )
}
