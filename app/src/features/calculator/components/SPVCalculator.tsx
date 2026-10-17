import { Box, Button, Stack, Text, Grid } from '@chakra-ui/react'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { scrollPageToTop } from '@/utils/dom'
import { FormSelect } from '@/components/common'
import { toaster } from '@/components/ui'
import { useCultivars } from '@/features/cultivars'
import { formatValue } from '@/utils/formatting'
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
  useSPVCalculator,
  validatePositive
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
    const { form, result, standards, standardsLoading, standardsError, comparisons, setForm, setResult, calculate, addToComparison, clearForm, isInline, isComparisonFull } = useSPVCalculator();
    const navigate = useNavigate();
    const { cultivarGroups, cultivars } = useCultivars();
    const resultRef = useRef<HTMLDivElement | null>(null)
    // Only a user-triggered calculation scrolls, never a result restored from session.
    const shouldScrollRef = useRef(false)
    // MotionConfig already collapses the spring, but scrollIntoView is imperative DOM
    // outside its reach and needs the same signal.
    const prefersReducedMotion = useReducedMotion()

    const selectedCultivar = cultivars.find(c => c.name === form.cultivarName)
    // Editable when nothing is recorded to fall back on. Recomputed from form and
    // standards, not from customPMS's null-ness, so a cultivar change stays correct.
    const isCustom = isCustomStandard(form, selectedCultivar, standards)
    const knownStandardPMS = !isCustom && selectedCultivar
        ? formatValue(getPMS(selectedCultivar, form, standards, language), locale, language, ' g')
        : '-'
    const hasUserInput = JSON.stringify(form) !== JSON.stringify(emptyForm)

    const handleChange = (key: keyof FormState, value: string) => {
        let nextForm = { ...form, [key]: value }
        // The option list swaps wholesale on a cultivar change, so a retained id can point
        // at nothing — which reads as "Other" with no PMS.
        if (key === 'cultivarName') {
            const prevIsBrs = selectedCultivar?.is_brs ?? false
            const nextIsBrs = cultivars.find(c => c.name === value)?.is_brs ?? false
            if (prevIsBrs !== nextIsBrs) {
                nextForm = { ...nextForm, cultivarStandard: '', customPMS: null }
            }
        }
        setForm(nextForm)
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

    function handleCalculate(e?: React.SyntheticEvent) {
        if (e) e.preventDefault();

        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }

        if (!isFormValid(form, selectedCultivar, standards, language)) {
            toaster.create({
                title: t('calculator.fillAllFieldsToast'),
                type: "error",
                duration: 4000,
                closable: true,
            })
            return
        }

        const newResult = calculate() ?? null
        if (newResult) shouldScrollRef.current = true
    }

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
        })
        return () => cancelAnimationFrame(frame)
    }, [result, prefersReducedMotion])

    const handleAddToComparison = (areaInput: string) => {
        // Counted before the add: the hook's state is stale for the rest of this render.
        const heldBefore = comparisons.length
        const outcome = addToComparison(areaInput)
        const REFUSAL_KEY = {
            full: 'comparison.limitReached',
            duplicate: 'comparison.duplicate',
        } as const
        toaster.create({
            title: outcome === 'added' ? t('comparison.addedToast') : t(REFUSAL_KEY[outcome]),
            type: outcome === 'added' ? 'success' : 'error',
            duration: outcome === 'added' ? 2000 : 4000,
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
        // After the new route paints, not before: scrolling the outgoing page to the
        // top leaves the incoming one wherever the browser put it. Never smooth
        // across a route change — it animates over a page being replaced.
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
                <Stack as="form" onSubmit={handleCalculate} gap={3}>
                    <FormSelect
                        label={t('calculator.cultivarLabel')}
                        value={form.cultivarName}
                        groups={cultivarGroups}
                        onChange={(v) => handleChange('cultivarName', v)}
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
                        errorText={standardsError ? t('calculator.brsStandardsLoadError') : undefined}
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
                        />
                    )}

                    <NumericFields form={form} onUpdate={handleChange} />

                    <PressableFull>
                        <Button
                            type="submit"
                            size="md"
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
                        color="muted"
                        disabled={!hasUserInput}
                        onClick={clearForm}
                    >
                        {t('comparison.clearForm')}
                    </Button>
                </Stack>
            </Box>

            <Box ref={resultRef} minW={0} display={{ base: result ? 'block' : 'none', xl: result ? 'block' : 'none' }}>
                {result && form && (
                    <SPVResult
                        result={result}
                        formState={form}
                        weightPerHectare={form.weightPerHectare}
                        standards={standards}
                        onPdfDelivered={clearForm}
                        onAddToComparison={handleAddToComparison}
                        isComparisonFull={isComparisonFull}
                    />
                )}
            </Box>
        </Grid>
    )
}
