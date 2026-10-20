import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Box, Button, Heading, Stack, Text } from '@chakra-ui/react'
import { useLocation, useNavigate } from 'react-router-dom'
import { MdOutlineBalance, MdNotes } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { EmptyState } from '@/components/common'
import { formatDeltaPercent } from '@/utils/formatting'
import { buildComparisonReport, computeComparisonMetrics, openInCalculator, useComparisons } from '@/features/calculator'
import { showUndoToast } from '@/components/ui'
import { useAuth } from '@/features/auth'
import { putHistory } from '@/features/history/storage/historyStorage'
import { buildComparisonHistoryEntry } from '@/features/history/utils/comparisonHistory'
import { parseEntryArea, useRecordNegotiation } from '@/features/negotiations'
import { shareOrCopyText } from '@/lib/share'
import { useWakeLock } from '../hooks/useWakeLock'
import type { ComparisonLoad } from '../types/comparisonLoad'
import { readComparisonLoad } from '../utils/calculatorLoad'
import { formatIndicator } from '../utils/comparisonFormat'
import { comparisonLabels, comparisonLabelsById } from '../utils/entryLabel'
import { buildComparisonShareText } from '../utils/shareText'
import { CalculationTrace } from './CalculationTrace'
import { ComparisonCultivars } from './ComparisonCultivars'
import { ComparisonDashboard } from './ComparisonDashboard'
import { ComparisonDetails } from './ComparisonDetails'
// By path, never through the feature barrel: this dialog pulls in the PDF
// stack, and the barrel is imported eagerly.
import { ComparisonPdfDialog } from './ComparisonPdfDialog'
import type { ClientData } from './GeneratePDFDialog'
import { ComparisonReport } from './ComparisonReport'
import { ComparisonLegendBar, ComparisonSubjects } from './ComparisonSubjects'
import { ComparisonVerdict } from './ComparisonVerdict'

export function ComparisonPage() {
    const { t, language, locale } = useLanguage()
    const navigate = useNavigate()
    const location = useLocation()
    const { brand } = useAuth()
    const recordNegotiation = useRecordNegotiation()
    const { comparisons, removeComparison, insertComparison, replaceComparisons } = useComparisons()
    useWakeLock(comparisons.length > 0)

    const applyLoad = useEffectEvent((load: ComparisonLoad) => {
        const previous = comparisons
        const incoming = new Set(load.entries.map((entry) => entry.id))
        replaceComparisons(load.entries)
        // Only work that would be lost needs a way back.
        if (!previous.some((entry) => !incoming.has(entry.id))) return
        showUndoToast({
            title: t('comparison.openedToast'),
            actionLabel: t('common.undo'),
            onUndo: () => replaceComparisons(previous),
        })
    })
    // Router state is kept in history.state and survives a reload, so a load is cleared as it is
    // read. The ref stops a StrictMode re-run applying it twice.
    const consumedLoadKey = useRef<string | null>(null)
    useEffect(() => {
        const load = readComparisonLoad(location.state)
        if (!load || consumedLoadKey.current === location.key) return
        consumedLoadKey.current = location.key
        applyLoad(load)
        navigate(location.pathname, { replace: true, state: null })
    }, [location.key, location.pathname, location.state, navigate])

    const handleRemove = (id: string) => {
        const index = comparisons.findIndex((entry) => entry.id === id)
        const entry = comparisons[index]
        if (!entry) return
        removeComparison(id)
        showUndoToast({
            title: t('comparison.removedToast'),
            actionLabel: t('common.undo'),
            onUndo: () => insertComparison(entry, index),
        })
    }

    // The calculator takes the entry over; it removes it there so a failed
    // navigation never loses the calculation.
    const handleEdit = (id: string) => openInCalculator(navigate, { kind: 'edit', entryId: id })

    const [a, b] = comparisons
    // Snapshots are frozen, so entry identity changes only on add or remove — exactly
    // when the metrics should recompute.
    const metrics = useMemo(() => (a && b ? computeComparisonMetrics(a, b, language) : null), [a, b, language])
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
                      (value) => formatDeltaPercent(value, locale),
                      labels,
                  )
                : [],
        [metrics, a, b, t, language, locale, labels],
    )

    // Built in the click, not ahead: navigator.share must run inside the gesture.
    const handleShare = () => {
        if (!a) return
        void shareOrCopyText(buildComparisonShareText({ a, b, metrics, labels, t, language, locale }), {
            copied: t('common.summaryCopied'),
            failed: t('common.copyFailed'),
        }).then((delivery) => {
            if (!delivery || !b) return
            recordNegotiation({
                kind: 'comparison',
                format: 'summary',
                delivery,
                entries: [a, b].map((entry) => ({
                    form: entry.form,
                    result: entry.result,
                    standardName: entry.standardName,
                    areaHa: parseEntryArea(entry.areaHa, language),
                })),
            })
        })
    }

    // A failed write only warns: the PDF is already in the client's hands.
    const handlePdfDelivered = (client: ClientData) => {
        const [first, second] = comparisons
        if (!brand || !first || !second) return
        putHistory(buildComparisonHistoryEntry(brand.id, [first, second], client, Date.now(), crypto.randomUUID())).catch(
            (error: unknown) => console.warn('[history] could not save the comparison', error),
        )
    }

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
                <ComparisonSubjects entries={comparisons} labels={labels} onRemove={handleRemove} ref={subjectsRef} />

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
                        <ComparisonCultivars a={a} b={b} labels={labels} />
                    </>
                ) : (
                    <Text textStyle="body" color="muted">
                        {t('comparison.addSecondHint')}
                    </Text>
                )}

                <ComparisonDetails
                    entries={comparisons}
                    onRemove={handleRemove}
                    onEdit={handleEdit}
                    defaultOpen={comparisons.length < 2}
                />

                {/* No clear-all: with two entries each removable, it saved one tap and cost a third
                    button with no symmetric place to stand. */}
                <Stack
                    direction={{ base: 'column', sm: 'row' }}
                    gap={2}
                    align={{ base: 'stretch', sm: 'center' }}
                    pt={2}
                >
                    <Stack direction="row" gap={2} flex="1" minW={0}>
                        <Button
                            flex="1"
                            minW={0}
                            size="sm"
                            minH={12}
                            bg="secondaryContainer"
                            color="onSecondaryContainer"
                            fontWeight="semibold"
                            borderRadius="control"
                            _hover={{ bg: { _light: 'pasture.200', _dark: 'pasture.700' } }}
                            _active={{ bg: { _light: 'pasture.300', _dark: 'pasture.900' } }}
                            disabled={!metrics}
                            onClick={handleShare}
                        >
                            <MdNotes />
                            {t('common.sendSummary')}
                        </Button>
                        <Box flex="1" minW={0}>
                            <ComparisonPdfDialog entries={comparisons} onPdfDelivered={handlePdfDelivered} />
                        </Box>
                    </Stack>
                    <CalculationTrace entries={comparisons} labels={labels} />
                </Stack>
            </Stack>
        </Box>
    )
}
