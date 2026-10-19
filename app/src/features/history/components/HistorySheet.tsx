import { Suspense, lazy, useState } from 'react'
import { Box, Button, Flex, Text } from '@chakra-ui/react'
import { useNavigate } from 'react-router-dom'
import { MdCheck, MdHistory, MdIosShare, MdOutlinePushPin, MdPictureAsPdf, MdPushPin } from 'react-icons/md'
import { BottomSheet } from '@/components/common/BottomSheet'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { SearchBar } from '@/components/common/SearchBar'
import { dismissSnackbar, showSnackbar, showUndoToast } from '@/components/ui/undoToast'
import { openInCalculator, openInComparison } from '@/features/calculator/utils/calculatorLoad'
import { computeComparisonMetrics } from '@/features/calculator/utils/comparisonMetrics'
import { comparisonLabelsById } from '@/features/calculator/utils/entryLabel'
import { computeAreaResult } from '@/features/calculator/utils/areaResult'
import { buildComparisonShareText, buildResultShareText } from '@/features/calculator/utils/shareText'
import { useLanguage } from '@/i18n'
import { shareOrCopyText } from '@/lib/share'
import { useHistoryEntries } from '../hooks/useHistoryEntries'
import { HISTORY_PINNED_MAX, clearLocalHistory, deleteHistory, putHistory } from '../storage/historyStorage'
import { isComparisonHistory, type CalculationHistoryEntry, type HistoryEntry } from '../types'
import { groupByDay } from '../utils/groupByDay'
import {
  historyClientLine,
  historyHeadline,
  historyResultLine,
  historyRowLabel,
  matchesHistoryQuery,
} from '../utils/historyRow'
import { HistoryAvatar, HistoryRow, type HistoryRowAction } from './HistoryRow'

// By path, as everything lazy here is: through a barrel it would land in the entry chunk.
const GeneratePdfDialog = lazy(() =>
  import('@/features/calculator/components/GeneratePDFDialog').then((module) => ({ default: module.GeneratePdfDialog })),
)

const ComparisonPdfDialog = lazy(() =>
  import('@/features/calculator/components/ComparisonPdfDialog').then((module) => ({ default: module.ComparisonPdfDialog })),
)

// Below this the list fits a screen, and a search box would only be a thing to skip.
const SEARCH_FROM = 6

interface HistorySheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function HistorySheet({ open, onOpenChange }: HistorySheetProps) {
  const { t, locale, language } = useLanguage()
  const navigate = useNavigate()
  const { entries, loading, loadedAt } = useHistoryEntries()
  const [query, setQuery] = useState('')
  const [withPdfOnly, setWithPdfOnly] = useState(false)
  const [confirmingClear, setConfirmingClear] = useState(false)
  const [resharing, setResharing] = useState<HistoryEntry | null>(null)
  // Day headers stick just under the search block, whose height changes with the chip.
  const [searchHeight, setSearchHeight] = useState(0)

  const showSearch = entries.length >= SEARCH_FROM
  const hasPdf = entries.some((entry) => entry.frozenAt)
  // Hidden controls must not keep filtering: a chip or query the user can no longer see would
  // leave an empty list with nothing to undo it.
  const activeQuery = showSearch ? query : ''
  const onlyPdf = showSearch && hasPdf && withPdfOnly

  const visible = entries.filter(
    (entry) => (!onlyPdf || entry.frozenAt) && matchesHistoryQuery(entry, activeQuery, t),
  )
  const pinned = visible.filter((entry) => entry.pinned)
  const days = groupByDay(
    visible.filter((entry) => !entry.pinned),
    loadedAt,
    locale,
    { today: t('history.today'), yesterday: t('history.yesterday') },
  )
  const timeFormat = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' })
  const textContext = { t, locale, language }

  const restore = (entry: CalculationHistoryEntry) => {
    // Replaces the entry that holds ?history, so the sheet closes with the navigation and
    // back does not reopen it.
    openInCalculator(
      navigate,
      { kind: 'restore', historyId: entry.id, form: entry.form, areaHa: entry.areaHa },
      { replace: true },
    )
  }

  const openEntry = (entry: HistoryEntry) => {
    // Replaces the entry that holds ?history, so back from the comparison is the calculator.
    if (isComparisonHistory(entry)) openInComparison(navigate, entry.entries)
    else restore(entry)
  }

  const remove = (entry: HistoryEntry) => {
    void deleteHistory(entry.id).then(
      () =>
        showUndoToast({
          title: t(isComparisonHistory(entry) ? 'history.comparisonRemovedToast' : 'history.removedToast'),
          actionLabel: t('common.undo'),
          onUndo: () => void putHistory(entry),
        }),
      (error: unknown) => console.warn('[history] could not remove the entry', error),
    )
  }

  const togglePin = (entry: HistoryEntry) => {
    if (entry.pinned) {
      const unpinned = { ...entry }
      delete unpinned.pinned
      void putHistory(unpinned).then(
        () =>
          showUndoToast({
            title: t(isComparisonHistory(entry) ? 'history.comparisonUnpinnedToast' : 'history.unpinnedToast'),
            actionLabel: t('common.undo'),
            onUndo: () => void putHistory(entry),
          }),
        (error: unknown) => console.warn('[history] could not unpin the entry', error),
      )
      return
    }
    if (entries.filter((item) => item.pinned).length >= HISTORY_PINNED_MAX) {
      showSnackbar(t('history.pinLimit', { max: HISTORY_PINNED_MAX }))
      return
    }
    void putHistory({ ...entry, pinned: true }).then(
      () => showSnackbar(t(isComparisonHistory(entry) ? 'history.comparisonPinnedToast' : 'history.pinnedToast')),
      (error: unknown) => console.warn('[history] could not pin the entry', error),
    )
  }

  // Built here, inside the menu's click, because navigator.share needs the gesture.
  const shareSummary = (entry: HistoryEntry) => {
    if (isComparisonHistory(entry)) {
      const [a, b] = entry.entries
      shareOrCopyText(
        buildComparisonShareText({
          a,
          b,
          metrics: computeComparisonMetrics(a, b, language),
          labels: comparisonLabelsById(entry.entries, t, language),
          t,
          language,
          locale,
        }),
        { copied: t('common.summaryCopied'), failed: t('common.copyFailed') },
      )
      return
    }
    const area = computeAreaResult(entry.areaHa ?? '', entry.form.weightPerHectare, entry.result.investmentPerHectare, language)
    shareOrCopyText(
      buildResultShareText({
        form: entry.form,
        result: entry.result,
        standardName: entry.form.cultivarStandard === 'other' ? t('calculator.standardOther') : entry.standardName,
        areaHa: area ? area.areaHa : null,
        t,
        language,
        locale,
      }),
      { copied: t('common.summaryCopied'), failed: t('common.copyFailed') },
    )
  }

  const actionsFor = (entry: HistoryEntry): HistoryRowAction[] => [
    ...(entry.frozenAt
      ? [
          {
            key: 'resend',
            label: t('history.resendPdf'),
            icon: MdPictureAsPdf,
            onSelect: () => {
              showSnackbar(t('history.preparingPdf'))
              setResharing(entry)
            },
          },
        ]
      : []),
    { key: 'share', label: t('history.shareSummary'), icon: MdIosShare, onSelect: () => shareSummary(entry) },
    {
      key: 'pin',
      label: t(entry.pinned ? 'history.unpin' : 'history.pin'),
      icon: entry.pinned ? MdPushPin : MdOutlinePushPin,
      onSelect: () => togglePin(entry),
    },
  ]

  const renderRow = (entry: HistoryEntry) => {
    const clientLine = historyClientLine(entry, t)
    return (
      <HistoryRow
        key={entry.id}
        leading={
          isComparisonHistory(entry) || entry.frozenAt ? (
            <HistoryAvatar kind="pdf" />
          ) : (
            <HistoryAvatar kind="initial" initial={entry.cultivarName.charAt(0).toUpperCase()} />
          )
        }
        headline={historyHeadline(entry, textContext)}
        supporting={[historyResultLine(entry, textContext), ...(clientLine ? [clientLine] : [])]}
        time={timeFormat.format(entry.at)}
        label={historyRowLabel(entry, { ...textContext, time: timeFormat.format(entry.at) })}
        moreLabel={t('history.moreActions')}
        removeLabel={t('history.removeLabel')}
        actions={actionsFor(entry)}
        onOpen={() => openEntry(entry)}
        onRemove={() => remove(entry)}
      />
    )
  }

  const renderGroup = (label: string, group: HistoryEntry[], stickyTop: number) => (
    <Box as="section" key={label}>
      {/* Sticky under the search, so the day stays named while its rows scroll. */}
      <Text
        as="h3"
        textStyle="label"
        color="muted"
        position="sticky"
        top={`${stickyTop}px`}
        zIndex={1}
        bg="surface"
        px={4}
        py={2}
      >
        {label}
      </Text>
      <Box as="ul" listStyleType="none" m={0} p={0}>
        {group.map(renderRow)}
      </Box>
    </Box>
  )

  // Before the first read there is nothing to say yet, and "empty" would flash on every open.
  const isEmpty = !loading && entries.length === 0
  const hasNoMatch = !isEmpty && visible.length === 0

  const clear = () => {
    setConfirmingClear(false)
    dismissSnackbar()
    void clearLocalHistory().then(
      () => {
        setQuery('')
        setWithPdfOnly(false)
      },
      (error: unknown) => console.warn('[history] could not clear the history', error),
    )
  }

  return (
    <>
      <BottomSheet
        open={open}
        onOpenChange={onOpenChange}
        title={t('history.title')}
        actions={
          <Button variant="ghost" color="primary" minH={12} disabled={loading || isEmpty} onClick={() => setConfirmingClear(true)}>
            {t('history.clear')}
          </Button>
        }
        bodyProps={{ px: 0, py: 0 }}
        contentMaxW="640px"
      >
        {loading ? null : isEmpty ? (
          <EmptyState icon={MdHistory} title={t('history.emptyTitle')} description={t('history.empty')} />
        ) : (
          <>
            {showSearch && (
              <Box
                ref={(node: HTMLDivElement | null) => {
                  if (node) setSearchHeight(node.offsetHeight)
                }}
                position="sticky"
                top={0}
                zIndex={2}
                bg="surface"
                px={4}
                py={2}
              >
                <SearchBar value={query} onChange={setQuery} placeholder={t('history.searchPlaceholder')} />
                {hasPdf && (
                  <Flex mt={2}>
                    <Button
                      size="sm"
                      variant="outline"
                      aria-pressed={onlyPdf}
                      onClick={() => setWithPdfOnly(!withPdfOnly)}
                      borderRadius="control"
                      borderColor={onlyPdf ? 'transparent' : 'border'}
                      bg={onlyPdf ? 'secondaryContainer' : 'transparent'}
                      color={onlyPdf ? 'onSecondaryContainer' : 'text'}
                      minH={12}
                    >
                      {onlyPdf && <MdCheck />}
                      {t('history.filterWithPdf')}
                    </Button>
                  </Flex>
                )}
              </Box>
            )}
            {hasNoMatch ? (
              <Text textStyle="body" color="muted" textAlign="center" py={8} px={4}>
                {t('history.noMatch', { query: activeQuery })}
              </Text>
            ) : (
              <>
                {pinned.length > 0 && renderGroup(t('history.pinnedGroup'), pinned, searchHeight)}
                {days.map((day) => renderGroup(day.label, day.entries, searchHeight))}
              </>
            )}
          </>
        )}
      </BottomSheet>

      <ConfirmDialog
        open={confirmingClear}
        title={t('history.clearConfirm')}
        confirmLabel={t('history.clearAction')}
        onConfirm={clear}
        onCancel={() => setConfirmingClear(false)}
      />

      {resharing && (
        <Suspense fallback={null}>
          {isComparisonHistory(resharing) ? (
            <ComparisonPdfDialog
              entries={resharing.entries}
              reshare={{
                clientData: { clientName: resharing.clientName ?? '', farmName: resharing.farmName ?? '' },
                onDone: () => setResharing(null),
              }}
            />
          ) : (
            <GeneratePdfDialog
              spvResult={resharing.result}
              spvFormState={resharing.form}
              spvAreaResult={computeAreaResult(
                resharing.areaHa ?? '',
                resharing.form.weightPerHectare,
                resharing.result.investmentPerHectare,
                language,
              )}
              // The standard survives as a name only; the report needs nothing more of it.
              standards={[
                {
                  id: resharing.form.cultivarStandard,
                  name:
                    resharing.form.cultivarStandard === 'other' ? t('calculator.standardOther') : resharing.standardName,
                  pms: {},
                },
              ]}
              reshare={{
                clientData: { clientName: resharing.clientName ?? '', farmName: resharing.farmName ?? '' },
                onDone: () => setResharing(null),
              }}
            />
          )}
        </Suspense>
      )}
    </>
  )
}
