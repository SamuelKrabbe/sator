import { Box, Button, Stack, Text, Grid } from '@chakra-ui/react'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { focusAndScrollIntoView, scrollPageToTop } from '@/utils/dom'
import { FormSelect } from '@/components/common'
import { showUndoToast, toaster } from '@/components/ui'
import { useCachedCultivarDetails, useCultivars } from '@/features/cultivars'
import { useHistoryEntries } from '@/features/history/hooks/useHistoryEntries'
import { recentCultivarNames } from '@/features/history/utils/recentCultivars'
import { maybeOfferInstall } from '@/features/install/installToast'
import { CultivarCombobox } from './CultivarCombobox'
import { formatCountValue, formatValue } from '@/utils/formatting'
import { parseCalculatedNumber } from '@/utils/numbers'
import { useLanguage } from '@/i18n'
import { springs } from '@/theme/springs'
import {
  type FormState,
  NumericField,
  NumericFields,
  SPVResult,
  emptyForm,
  getPMS,
  isCustomStandard,
  isFormValid,
  readCalculatorLoad,
  useSPVCalculator,
  useWakeLock,
  validatePositive,
  type CalculatorLoad
} from '@/features/calculator'

// motion.create(Button) collides with Chakra's own transition prop; a motion.div
// wrapper gets the same tap effect, since pointerdown bubbles.
const pressSpring = springs.standard.spatial.fast
const pressTransition = {
  type: 'spring' as const,
  stiffness: pressSpring.stiffness,
  damping: pressSpring.damping,
  mass: pressSpring.mass,
}

function PressableFull({ children }: { children: React.ReactNode }) {
  return (
    // tabIndex -1: motion gives a whileTap element tabindex 0, putting this div in
    // the Tab order ahead of the button, where Enter activates nothing.
    <motion.div tabIndex={-1} style={{ width: '100%' }} whileTap={{ scale: 0.98 }} transition={pressTransition}>
      {children}
    </motion.div>
  )
}

export function SPVCalculator() {
    const { t, locale, language } = useLanguage();
    const { form, result, standards, standardsLoading, standardsError, comparisons, removeComparison, insertComparison, areaInput, setAreaInput, setForm, setResult, calculate, addToComparison, clearForm, selectCultivar, loadEntry, freezeHistory, isInline, isComparisonFull } = useSPVCalculator();
    useWakeLock(result !== null);
    const navigate = useNavigate();
    const location = useLocation();
    const { cultivarGroups, cultivars, isLoading: cultivarsLoading } = useCultivars();
    const { entries: historyEntries } = useHistoryEntries()
    const recentNames = useMemo(
        () => recentCultivarNames(historyEntries, new Set(cultivars.map((c) => c.name))),
        [historyEntries, cultivars],
    )
    const resultRef = useRef<HTMLDivElement | null>(null)
    const formRef = useRef<HTMLDivElement | null>(null)
    // Set by a rejected Calculate so every field shows its error at once. The counter
    // re-fires the focus effect for each attempt, even when the flag is already set.
    const [submitAttempted, setSubmitAttempted] = useState(false)
    // Each field keeps its own touched flag; a cleared form remounts them so emptied fields read as new.
    const [formGeneration, setFormGeneration] = useState(0)
    const [rejectedAttempts, setRejectedAttempts] = useState(0)
    // Only a user-triggered calculation scrolls, never a result restored from session.
    const shouldScrollRef = useRef(false)
    // MotionConfig already collapses the spring, but scrollIntoView is imperative DOM
    // outside its reach and needs the same signal.
    const prefersReducedMotion = useReducedMotion()
    // Cleared before each run so an identical result is spoken again.
    const [announcement, setAnnouncement] = useState('')

    const selectedCultivar = cultivars.find(c => c.name === form.cultivarName)
    const cultivarDetails = useCachedCultivarDetails(selectedCultivar?.id)
    // Editable when nothing is recorded to fall back on. Recomputed from form and
    // standards, not from customPMS's null-ness, so a cultivar change stays correct.
    const isCustom = isCustomStandard(form, selectedCultivar, standards)
    const knownStandardPMS = !isCustom && selectedCultivar
        ? formatValue(getPMS(selectedCultivar, form, standards, language), locale, language, ' g')
        : '—'
    const hasUserInput = JSON.stringify(form) !== JSON.stringify(emptyForm)

    const requiredErrorFor = (value: string) =>
        submitAttempted && !value ? t('common.requiredField') : undefined

    const handleChange = (key: keyof FormState, value: string) => {
        if (key === 'cultivarName') {
            selectCultivar(value)
            return
        }
        setForm({ ...form, [key]: value })
        setResult(null)
    }

    const handleStandardChange = (value: string) => {
        const standard = standards.find(s => s.id === value)
        const recorded = selectedCultivar && standard ? standard.pms[selectedCultivar.id] : undefined
        const needsCustomPMS = value === 'other' || (value !== '' && recorded === undefined)
        const nextForm: FormState = {
            ...form,
            cultivarStandard: value,
            customPMS: needsCustomPMS ? (form.customPMS ?? '') : null,
        }
        setForm(nextForm)
        setResult(null)
    }

    const handleClearForm = () => {
        const snapshot = { form, result, areaInput }
        setSubmitAttempted(false)
        setFormGeneration(n => n + 1)
        clearForm()
        showUndoToast({
            title: t('calculator.formClearedToast'),
            actionLabel: t('common.undo'),
            onUndo: () => {
                setForm(snapshot.form)
                setResult(snapshot.result)
                setAreaInput(snapshot.areaInput)
            },
        })
    }

    function handleCalculate(e?: React.SyntheticEvent) {
        if (e) e.preventDefault();

        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }

        if (!isFormValid(form, selectedCultivar, standards, language)) {
            setSubmitAttempted(true)
            setRejectedAttempts(n => n + 1)
            return
        }

        setSubmitAttempted(false)
        setAnnouncement('')
        const newResult = calculate() ?? null
        if (newResult) {
            shouldScrollRef.current = true
            maybeOfferInstall(t)
        }
    }

    // After the errors render, so aria-invalid is on the DOM when the first one is looked up.
    useEffect(() => {
        if (rejectedAttempts === 0) return
        const firstInvalid = formRef.current?.querySelector<HTMLElement>(
            '[aria-invalid="true"]:not([aria-hidden="true"])',
        )
        if (firstInvalid) focusAndScrollIntoView(firstInvalid)
    }, [rejectedAttempts])

    const applyLoad = useEffectEvent((load: CalculatorLoad) => {
        if (load.kind === 'cultivar') {
            selectCultivar(load.cultivarName)
            return
        }
        if (load.kind === 'restore') {
            const snapshot = { form, result, areaInput }
            const wasDirty = hasUserInput
            setSubmitAttempted(false)
            setAnnouncement('')
            // Reading the result is the point; a focused field would open the keyboard over it.
            if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
            loadEntry(load.form, load.areaHa ?? '')
            shouldScrollRef.current = true
            // Only work that would be lost needs a way back.
            if (wasDirty) {
                showUndoToast({
                    title: t('history.restoredToast'),
                    actionLabel: t('common.undo'),
                    onUndo: () => {
                        setForm(snapshot.form)
                        setResult(snapshot.result)
                        setAreaInput(snapshot.areaInput)
                    },
                })
            }
            return
        }
        const index = comparisons.findIndex((held) => held.id === load.entryId)
        const entry = comparisons[index]
        if (!entry) return
        const snapshot = { form, result, areaInput }
        setSubmitAttempted(false)
        removeComparison(entry.id)
        loadEntry(entry.form, entry.areaHa ?? '')
        showUndoToast({
            title: t('comparison.movedToast'),
            actionLabel: t('common.undo'),
            onUndo: () => {
                setForm(snapshot.form)
                setResult(snapshot.result)
                setAreaInput(snapshot.areaInput)
                insertComparison(entry, index)
            },
        })
    })
    // Router state is kept in history.state and survives a reload and an Android discard,
    // so a load is cleared as it is read. The ref stops a StrictMode re-run applying it twice.
    const consumedLoadKey = useRef<string | null>(null)
    useEffect(() => {
        const load = readCalculatorLoad(location.state)
        if (!load || consumedLoadKey.current === location.key) return
        // The BRS flag is read off the list, and a cached list can predate the cultivar.
        if (load.kind === 'cultivar' && !cultivars.some((c) => c.name === load.cultivarName)) return
        consumedLoadKey.current = location.key
        applyLoad(load)
        navigate(location.pathname, { replace: true, state: null })
    }, [location.key, location.pathname, location.state, navigate, cultivars])

    const announceResult = useEffectEvent(() => {
        if (!result) return
        const isThrow = form.plantationMethod === 'throw'
        const unit = isThrow ? t('calculator.unitM2') : t('calculator.unitLinearM')
        const headline = isThrow ? result.pureAndViableSeedsPerM2 : result.pureAndViableSeedsPerLinearM
        setAnnouncement(t('calculator.resultAnnouncement', {
            label: t('calculator.pureSeedsPerUnit', { unit }),
            value: formatCountValue(parseCalculatedNumber(headline), locale),
        }))
    })

    // rAF starts the scroll on the frame the entrance spring begins, rather than a
    // timeout racing it.
    useEffect(() => {
        if (!result || !shouldScrollRef.current) return
        shouldScrollRef.current = false
        const frame = requestAnimationFrame(() => {
            resultRef.current?.scrollIntoView({
                behavior: prefersReducedMotion ? 'auto' : 'smooth',
                block: 'start',
            })
            announceResult()
        })
        return () => cancelAnimationFrame(frame)
    }, [result, prefersReducedMotion])

    const handleAddToComparison = () => {
        // Counted before the add: the hook's state is stale for the rest of this render.
        const heldBefore = comparisons.length
        const outcome = addToComparison(areaInput)
        const REFUSAL_KEY = {
            full: 'comparison.limitReached',
            duplicate: 'comparison.duplicate',
        } as const
        // The first add teaches the flow: the form stays filled so one field can change
        // for the second. The second add navigates away, so its short toast is enough.
        const isFirstAdd = outcome === 'added' && heldBefore === 0
        toaster.create({
            title: outcome === 'added'
                ? t(isFirstAdd ? 'comparison.addedFirstToast' : 'comparison.addedToast')
                : t(REFUSAL_KEY[outcome]),
            type: outcome === 'added' ? 'success' : 'error',
            duration: isFirstAdd ? 6000 : outcome === 'added' ? 2000 : 4000,
            closable: true,
        })
        if (outcome !== 'added') return
        // The first entry sends the user back to an empty form to enter the second;
        // the pair that completes it is only worth reading on /comparison.
        if (heldBefore === 0) {
            scrollPageToTop(prefersReducedMotion ? 'auto' : 'smooth')
            return
        }
        navigate('/comparison')
        // After the new route paints, or the outgoing page scrolls and the incoming one stays
        // put. Never smooth: it would animate over a page being replaced.
        requestAnimationFrame(() => scrollPageToTop('auto'))
    }

    return (
        <Grid
            templateColumns={{ base: 'minmax(0,1fr)', lg: result ? 'minmax(0,1fr) minmax(340px,420px)' : 'minmax(0,1fr)' }}
            gap={{ base: 0, lg: 6 }}
            alignItems="start"
            maxWidth={{ lg: result ? '900px' : '560px', xl: result ? '1100px' : '560px', '2xl': result ? '1280px' : '560px' }}
            mx={{ lg: 'auto' }}
        >
            <Box
                minW={0}
                // A card earns a border only against a visible peer: on mobile the screen edge is
                // the boundary, and on lg the form recedes so the result reads as the point.
                bg={{ base: 'transparent', lg: result ? 'surfaceContainer.low' : 'transparent' }}
                borderRadius={{ lg: 'surface' }}
                p={{ base: 0, lg: result ? 6 : 0 }}
            >
                <Stack as="form" key={formGeneration} ref={formRef} onSubmit={handleCalculate} gap={3}>
                    <CultivarCombobox
                        label={t('calculator.cultivarLabel')}
                        value={form.cultivarName}
                        groups={cultivarGroups}
                        recentNames={recentNames}
                        onChange={selectCultivar}
                        loading={cultivarsLoading}
                        errorText={requiredErrorFor(form.cultivarName)}
                    />
                    <FormSelect
                        label={t('calculator.standardLabel')}
                        value={form.cultivarStandard}
                        options={[
                            ...standards.map(s => ({ label: s.name, value: s.id })),
                            { label: t('calculator.standardOther'), value: 'other' },
                        ]}
                        onChange={handleStandardChange}
                        loading={standardsLoading}
                        errorText={requiredErrorFor(form.cultivarStandard) ?? (standardsError ? t('calculator.brsStandardsLoadError') : undefined)}
                    />

                    {isCustom ? (
                        <NumericField
                            testId="custom-pms-input"
                            label={t('calculator.pmsLabel')}
                            placeholder={t('calculator.valuePlaceholder')}
                            value={form.customPMS ?? ''}
                            onChange={(value) => handleChange('customPMS', value)}
                            validate={validatePositive}
                            unit="g"
                            showError={submitAttempted}
                        />
                    ) : (
                        <Box>
                            <Text textStyle="label" color="muted" mb={2}>
                                {t('calculator.pmsLabel')}
                            </Text>
                            <Text textStyle="body" color="text" data-testid="known-pms-input">
                                {knownStandardPMS}
                            </Text>
                        </Box>
                    )}

                    <FormSelect
                        label={t('calculator.methodLabel')}
                        value={form.plantationMethod}
                        options={[
                            { label: t('calculator.methodThrow'), value: 'throw' },
                            { label: t('calculator.methodInline'), value: 'inline' },
                        ]}
                        onChange={(v) => handleChange('plantationMethod', v)}
                        errorText={requiredErrorFor(form.plantationMethod)}
                    />

                    {isInline && (
                        <NumericField
                            testId="line-spacing-input"
                            label={t('calculator.lineSpacingLabel')}
                            placeholder={t('calculator.valuePlaceholder')}
                            value={form.plantationLineSpacing}
                            onChange={(value) => handleChange('plantationLineSpacing', value)}
                            validate={validatePositive}
                            unit="cm"
                            showError={submitAttempted}
                        />
                    )}

                    <NumericFields form={form} onUpdate={handleChange} showErrors={submitAttempted} details={cultivarDetails} />

                    <PressableFull>
                        <Button
                            type="submit"
                            size="md"
                            minH={12}
                            width="full"
                            bg="primary"
                            color="onPrimary"
                            textStyle="label"
                            borderRadius="control"
                            _active={{ bg: "primary.active" }}
                            mt={2}
                        >
                            {t('calculator.calculateButton')}
                        </Button>
                    </PressableFull>
                    {/* Always rendered, disabled when pristine: a button that only
                        appears once the form is dirty shifts everything below it. */}
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        minH={12}
                        color="muted"
                        disabled={!hasUserInput}
                        onClick={handleClearForm}
                    >
                        {t('comparison.clearForm')}
                    </Button>
                </Stack>
            </Box>

            {/* Outside the result box: that one is display none until a result exists, and a
                live region must already be in the tree when its text changes. */}
            <Box role="status" srOnly>{announcement}</Box>

            <Box ref={resultRef} minW={0} display={{ base: result ? 'block' : 'none', xl: result ? 'block' : 'none' }}>
                {result && form && (
                    <SPVResult
                        result={result}
                        formState={form}
                        weightPerHectare={form.weightPerHectare}
                        areaInput={areaInput}
                        onAreaChange={setAreaInput}
                        standards={standards}
                        onPdfDelivered={freezeHistory}
                        onAddToComparison={handleAddToComparison}
                        isComparisonFull={isComparisonFull}
                        details={cultivarDetails}
                    />
                )}
            </Box>
        </Grid>
    )
}
