import { Box, Button, Stack, Text, Grid } from '@chakra-ui/react'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'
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

// motion.create(Button) fails to typecheck — Chakra's Button already declares
// a `transition` style prop (CSS string) that collides with framer's
// `transition` prop (a spring/tween config object). A plain motion.div
// wrapper sidesteps the collision and gets the same tap-scale effect, since
// pointerdown on the child bubbles to it.
const pressSpring = springs.standard.spatial.fast
const pressTransition = {
  type: 'spring' as const,
  stiffness: pressSpring.stiffness,
  damping: pressSpring.damping,
  mass: pressSpring.mass,
}

function PressableFull({ children }: { children: React.ReactNode }) {
  return (
    <motion.div style={{ width: '100%' }} whileTap={{ scale: 0.98 }} transition={pressTransition}>
      {children}
    </motion.div>
  )
}

export function SPVCalculator() {
    const { t, locale } = useLanguage();
    const { form, result, standards, standardsLoading, standardsError, setForm, setResult, calculate, addToComparison, clearForm, isInline, isComparisonFull } = useSPVCalculator();
    const { cultivarGroups, cultivars } = useCultivars();
    const resultRef = useRef<HTMLDivElement | null>(null)
    // Set by handleCalculate, consumed by the effect below — scrolling only
    // follows a user-triggered calculation, never the initial mount when a
    // result is restored from sessionStorage.
    const shouldScrollRef = useRef(false)
    // main.tsx's MotionConfig reducedMotion="user" already collapses the
    // result's entrance spring; scrollIntoView is imperative DOM, outside
    // that library's reach, so it needs the same signal read directly.
    const prefersReducedMotion = useReducedMotion()

    const selectedCultivar = cultivars.find(c => c.name === form.cultivarName)
    // Editable whenever there's nothing recorded to fall back to — either the
    // explicit "Other" option, or a real standard with no PMS on file for the
    // selected cultivar (previously this threw "PMS inválido" instead of
    // letting the user type one in). Recomputed fresh every render from
    // (form, selectedCultivar, standards) — NOT read off form.customPMS's
    // null-ness — so it stays correct when the cultivar changes, not just
    // the standard.
    const isCustom = isCustomStandard(form, selectedCultivar, standards)
    const knownStandardPMS = !isCustom && selectedCultivar
        ? formatValue(getPMS(selectedCultivar, form, standards), locale, ' g')
        : '-'
    const hasUserInput = JSON.stringify(form) !== JSON.stringify(emptyForm)

    const handleChange = (key: keyof FormState, value: string) => {
        let nextForm = { ...form, [key]: value }
        // The standard option list is scoped to is_brs (own-brand standards vs
        // BRS-resolved ones — see useSPVCalculator) and swaps wholesale on a
        // cultivar change, unlike before this feature when it was invariant.
        // A retained cultivarStandard id can point at nothing in the new list,
        // which isCustomStandard silently reads as "Other" with no customPMS —
        // same hazard class as AuthProvider's clearCultivarStandardFromSession.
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

        if (!isFormValid(form, selectedCultivar, standards)) {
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

    // Fires on the same commit as SPVResult's entrance animation — the rAF
    // starts the scroll on the same frame the entrance spring begins,
    // instead of a fixed timeout racing (or lagging) the animation.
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
        const added = addToComparison(areaInput)
        toaster.create({
            title: added ? t('comparison.addedToast') : t('comparison.limitReached'),
            type: added ? 'success' : 'error',
            duration: added ? 2000 : 4000,
            closable: true,
        })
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
                // A card earns a border only when it has a visible peer — on
                // mobile the screen edge is the boundary, and once a result
                // exists on lg the form recedes (surface, no border) so the
                // result reads as the point (spec 5.3).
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
