import { useEffect, useMemo, useRef, useState } from 'react'
import { Box, Button, Heading, Stack, Text } from '@chakra-ui/react'
import { useNavigate } from 'react-router-dom'
import { MdOutlineBalance } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { EmptyState } from '@/components/common'
import { buildComparisonReport, computeComparisonMetrics, useComparisons } from '@/features/calculator'
import { formatIndicator } from '../utils/comparisonFormat'
import { comparisonLabels, comparisonLabelsById } from '../utils/entryLabel'
import { CalculationTrace } from './CalculationTrace'
import { ComparisonDashboard } from './ComparisonDashboard'
import { ComparisonDetails } from './ComparisonDetails'
// By path, never through the feature barrel: this dialog pulls in the PDF
// stack, and the barrel is imported eagerly.
import { ComparisonPdfDialog } from './ComparisonPdfDialog'
import { ComparisonReport } from './ComparisonReport'
import { ComparisonLegendBar, ComparisonSubjects } from './ComparisonSubjects'
import { ComparisonVerdict } from './ComparisonVerdict'

export function ComparisonPage() {
    const { t, language, locale } = useLanguage()
    const navigate = useNavigate()
    const { comparisons, removeComparison, clearComparisons } = useComparisons()

    const [a, b] = comparisons
    // Snapshots are frozen, so entry identity changes only on add or remove — exactly
    // when the metrics should recompute.
    const metrics = useMemo(() => (a && b ? computeComparisonMetrics(a, b) : null), [a, b])
    // Two entries of the same cultivar under the same standard read identically,
    // so the pair — never one entry alone — decides how each is named.
    const labelList = useMemo(() => comparisonLabels(comparisons, t, language), [comparisons, t, language])
    const labels = useMemo(() => comparisonLabelsById(comparisons, t, language), [comparisons, t, language])
    const subjectsRef = useRef<HTMLDivElement>(null)
    const [isLegendOffscreen, setIsLegendOffscreen] = useState(false)
    const isAmbiguous = labelList.some((label) => label.isAmbiguous)

    // The compact bar exists only to replace the legend once it leaves the
    // viewport; showing both at once just prints the same thing twice.
    useEffect(() => {
        const subjects = subjectsRef.current
        if (!isAmbiguous || !subjects) return

        const observer = new IntersectionObserver(
            ([observed]) => setIsLegendOffscreen(!observed.isIntersecting),
            { threshold: 0 },
        )
        observer.observe(subjects)
        return () => observer.disconnect()
    }, [isAmbiguous])
    const report = useMemo(
        () =>
            metrics && a && b
                ? buildComparisonReport(
                      metrics,
                      a,
                      b,
                      t,
                      (key, value) => formatIndicator(key, value, language, locale),
                      labels,
                  )
                : [],
        [metrics, a, b, t, language, locale, labels],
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
            <Heading textStyle="sectionTitle" color="text" mb={6}>{t('comparison.title')}</Heading>

            <Stack gap={6}>
                <ComparisonSubjects entries={comparisons} labels={labels} onRemove={removeComparison} ref={subjectsRef} />

                {metrics && a && b ? (
                    <>
                        {/* Everything below names the entries by chip alone, so the
                            legend has to stay reachable once the list scrolls off. */}
                        {isAmbiguous && (
                            <ComparisonLegendBar labels={labelList} isVisible={isLegendOffscreen} />
                        )}
                        <ComparisonVerdict metrics={metrics} a={a} b={b} labels={labels} />
                        <ComparisonDashboard metrics={metrics} a={a} b={b} labels={labels} />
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

                {/* Everything you do *with* a finished comparison sits together at the
                    end of it: export it, understand it, throw it away. Three labels
                    this long do not fit one row on a phone, so they stack — but not
                    as three equal slabs. Clearing destroys the thing the other two
                    act on, so it keeps its own row below them and never inherits the
                    stretch: same footprint would read as same weight. */}
                <Stack gap={2} pt={2}>
                    <Stack
                        direction={{ base: 'column', sm: 'row' }}
                        gap={2}
                        align={{ base: 'stretch', sm: 'center' }}
                    >
                        <ComparisonPdfDialog entries={comparisons} />
                        <CalculationTrace entries={comparisons} labels={labels} />
                    </Stack>
                    <Box>
                        <Button size="sm" variant="ghost" color="muted" onClick={clearComparisons}>
                            {t('comparison.clearAll')}
                        </Button>
                    </Box>
                </Stack>
            </Stack>
        </Box>
    )
}
