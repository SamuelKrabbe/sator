import { useMemo } from 'react'
import { Box, Button, Heading, HStack, Stack, Text } from '@chakra-ui/react'
import { useNavigate } from 'react-router-dom'
import { MdOutlineBalance } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { EmptyState } from '@/components/common'
import { buildComparisonReport, computeComparisonMetrics, useComparisons } from '@/features/calculator'
import { formatIndicator } from '../utils/comparisonFormat'
import { ComparisonDashboard } from './ComparisonDashboard'
import { ComparisonDetails } from './ComparisonDetails'
// By path, never through the feature barrel: this dialog pulls in the PDF
// stack, and the barrel is imported eagerly.
import { ComparisonPdfDialog } from './ComparisonPdfDialog'
import { ComparisonReport } from './ComparisonReport'
import { ComparisonSubjects } from './ComparisonSubjects'
import { ComparisonVerdict } from './ComparisonVerdict'

export function ComparisonPage() {
    const { t, language, locale } = useLanguage()
    const navigate = useNavigate()
    const { comparisons, removeComparison, clearComparisons } = useComparisons()

    const [a, b] = comparisons
    // A snapshot is frozen once added, so the entry objects only change
    // identity when one is added or removed — exactly when the metrics and the
    // report should recompute.
    const metrics = useMemo(() => (a && b ? computeComparisonMetrics(a, b) : null), [a, b])
    const report = useMemo(
        () =>
            metrics && a && b
                ? buildComparisonReport(metrics, a, b, t, (key, value) =>
                      formatIndicator(key, value, language, locale),
                  )
                : [],
        [metrics, a, b, t, language, locale],
    )

    if (comparisons.length === 0) {
        return (
            <EmptyState
                icon={MdOutlineBalance}
                title={t('comparison.emptyTitle')}
                description={t('comparison.empty')}
                action={{ label: t('calculator.calculateButton'), onClick: () => navigate('/') }}
            />
        )
    }

    return (
        // The argument is a column of prose and paired numbers; past ~900px the
        // two value cells stretch so far apart they stop reading as a pair.
        <Box maxW="900px" mx="auto">
            {/* The pt title ("Comparação de cálculos") wraps to two lines at
                360px and the two actions ("Exportar PDF", "Limpar comparação")
                don't fit beside it on one row — same overflow SPVResult.tsx
                solves for its own two long-labelled buttons: stack below the
                title under sm, sit beside it from sm up. Under sm the two split
                the row instead of huddling at its right edge, which left them
                crowding both the title and each other. */}
            <Stack direction={{ base: 'column', sm: 'row' }} justify="space-between" align={{ base: 'stretch', sm: 'center' }} gap={3} mb={6}>
                <Heading textStyle="sectionTitle" color="text">{t('comparison.title')}</Heading>
                <HStack gap={2} justify="flex-end" flexShrink={0}>
                    <ComparisonPdfDialog entries={comparisons} />
                    {/* Clearing throws the comparison away: it stays the quiet
                        one of the pair. */}
                    <Button size="sm" variant="ghost" color="muted" onClick={clearComparisons}>
                        {t('comparison.clearAll')}
                    </Button>
                </HStack>
            </Stack>

            <Stack gap={6}>
                <ComparisonSubjects entries={comparisons} onRemove={removeComparison} />

                {metrics && a && b ? (
                    <>
                        <ComparisonVerdict metrics={metrics} a={a} b={b} />
                        <ComparisonDashboard metrics={metrics} a={a} b={b} />
                        <ComparisonReport paragraphs={report} />
                    </>
                ) : (
                    <Text textStyle="body" color="muted">
                        {t('comparison.addSecondHint')}
                    </Text>
                )}

                <ComparisonDetails
                    entries={comparisons}
                    onRemove={removeComparison}
                    defaultOpen={comparisons.length < 2}
                />
            </Stack>
        </Box>
    )
}
