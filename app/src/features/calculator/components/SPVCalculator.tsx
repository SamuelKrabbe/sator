import { Box, Button, Stack, Text, Grid, useBreakpointValue } from '@chakra-ui/react'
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
  type Result,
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

// motion.create(Button) colide com a prop transition do próprio Chakra; um wrapper
// motion.div tem o mesmo efeito de toque, já que pointerdown borbulha.
const pressSpring = springs.standard.spatial.fast
const pressTransition = {
  type: 'spring' as const,
  stiffness: pressSpring.stiffness,
  damping: pressSpring.damping,
  mass: pressSpring.mass,
}

function PressableFull({ children }: { children: React.ReactNode }) {
  return (
    // tabIndex -1: o motion dá tabindex 0 a um elemento com whileTap, pondo esta div na
    // ordem de Tab antes do botão, onde o Enter não ativa nada.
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
    // Ligado por um Calcular rejeitado para todos os campos mostrarem o erro de uma vez. O
    // contador redispara o efeito de foco a cada tentativa, mesmo com a flag já ligada.
    const [submitAttempted, setSubmitAttempted] = useState(false)
    // Cada campo guarda a própria flag de touched; limpar o form os remonta como novos.
    const [formGeneration, setFormGeneration] = useState(0)
    const [rejectedAttempts, setRejectedAttempts] = useState(0)
    // Só um cálculo disparado pelo usuário rola a tela, nunca um resultado restaurado da sessão.
    const shouldScrollRef = useRef(false)
    // O MotionConfig já desliga a mola, mas scrollIntoView é DOM imperativo fora do alcance
    // dele e precisa do mesmo sinal.
    const prefersReducedMotion = useReducedMotion()
    // Limpo antes de cada execução para um resultado idêntico ser falado de novo.
    const [announcement, setAnnouncement] = useState('')
    // Editar um campo invalida o resultado, mas o card fica, esmaecido: sumir com ele fechava a
    // coluna lateral e jogava o form para o lado no desktop.
    const [staleShown, setStaleShown] = useState<{ form: FormState; result: Result } | null>(null)
    if (result && staleShown) setStaleShown(null)
    const shown = result ? { form, result } : staleShown
    const markStale = () => {
        if (result) setStaleShown({ form, result })
    }
    const isSideColumn = useBreakpointValue({ base: false, lg: true }, { ssr: false }) ?? false

    const selectedCultivar = cultivars.find(c => c.name === form.cultivarName)
    const cultivarDetails = useCachedCultivarDetails(selectedCultivar?.id)
    // Editável quando não há registro em que se apoiar. Recalculado do form e dos padrões,
    // não da nulidade de customPMS, para uma troca de cultivar continuar correta.
    const isCustom = isCustomStandard(form, selectedCultivar, standards)
    const knownStandardPMS = !isCustom && selectedCultivar
        ? formatValue(getPMS(selectedCultivar, form, standards, language), locale, language, ' g')
        : '—'
    const hasUserInput = JSON.stringify(form) !== JSON.stringify(emptyForm)

    const requiredErrorFor = (value: string) =>
        submitAttempted && !value ? t('common.requiredField') : undefined

    const handleChange = (key: keyof FormState, value: string) => {
        if (key === 'cultivarName') {
            handleCultivarSelect(value)
            return
        }
        markStale()
        setForm({ ...form, [key]: value })
        setResult(null)
    }

    const handleCultivarSelect = (name: string) => {
        markStale()
        selectCultivar(name)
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
        markStale()
        setForm(nextForm)
        setResult(null)
    }

    const handleClearForm = () => {
        const snapshot = { form, result, areaInput }
        setSubmitAttempted(false)
        setFormGeneration(n => n + 1)
        setStaleShown(null)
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
            // Recalcular um card esmaecido na coluna lateral não move nada: ele já está à vista.
            shouldScrollRef.current = !(staleShown && isSideColumn)
            maybeOfferInstall(t)
        }
    }

    // Depois de os erros renderizarem, para aria-invalid estar no DOM quando o primeiro for buscado.
    useEffect(() => {
        if (rejectedAttempts === 0) return
        const firstInvalid = formRef.current?.querySelector<HTMLElement>(
            '[aria-invalid="true"]:not([aria-hidden="true"])',
        )
        if (firstInvalid) focusAndScrollIntoView(firstInvalid)
    }, [rejectedAttempts])

    const applyLoad = useEffectEvent((load: CalculatorLoad) => {
        if (load.kind === 'cultivar') {
            handleCultivarSelect(load.cultivarName)
            return
        }
        // Uma entrada carregada é outro cálculo, não uma edição deste.
        setStaleShown(null)
        if (load.kind === 'restore') {
            const snapshot = { form, result, areaInput }
            const wasDirty = hasUserInput
            setSubmitAttempted(false)
            setAnnouncement('')
            // Ler o resultado é o objetivo; um campo focado abriria o teclado por cima dele.
            if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
            loadEntry(load.form, load.areaHa ?? '')
            shouldScrollRef.current = true
            // Só trabalho que se perderia precisa de volta.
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
    // O estado do router fica em history.state e sobrevive a reload e a descarte do Android,
    // então o load é limpo ao ser lido. O ref impede o StrictMode de aplicá-lo duas vezes.
    const consumedLoadKey = useRef<string | null>(null)
    useEffect(() => {
        const load = readCalculatorLoad(location.state)
        if (!load || consumedLoadKey.current === location.key) return
        // A flag BRS vem da lista, e uma lista em cache pode ser anterior à cultivar.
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

    // O rAF começa a rolagem no frame em que a mola de entrada começa, em vez de um timeout
    // disputando com ela.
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
        // Contado antes do add: o estado do hook fica obsoleto pelo resto deste render.
        const heldBefore = comparisons.length
        const outcome = addToComparison(areaInput)
        const REFUSAL_KEY = {
            full: 'comparison.limitReached',
            duplicate: 'comparison.duplicate',
        } as const
        // O primeiro add ensina o fluxo: o form fica preenchido para mudar um campo no segundo.
        // O segundo navega para outra página, então o toast curto basta.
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
        // A primeira entrada leva o usuário de volta a um form vazio para a segunda; o par que a
        // completa só vale ser lido em /comparison.
        if (heldBefore === 0) {
            scrollPageToTop(prefersReducedMotion ? 'auto' : 'smooth')
            return
        }
        navigate('/comparison')
        // Depois que a nova rota pinta, senão a página que sai rola e a que entra fica parada.
        // Nunca smooth: animaria sobre uma página sendo substituída.
        requestAnimationFrame(() => scrollPageToTop('auto'))
    }

    return (
        <Grid
            templateColumns={{ base: 'minmax(0,1fr)', lg: shown ? 'minmax(0,1fr) minmax(340px,420px)' : 'minmax(0,1fr)' }}
            gap={{ base: 0, lg: 6 }}
            alignItems="start"
            maxWidth={{ lg: shown ? '900px' : '560px', xl: shown ? '1100px' : '560px', '2xl': shown ? '1280px' : '560px' }}
            mx={{ lg: 'auto' }}
        >
            <Box
                minW={0}
                // Um card só ganha borda diante de um par visível: no mobile a borda da tela é o
                // limite, e no lg o form recua para o resultado ser o foco.
                bg={{ base: 'transparent', lg: shown ? 'surfaceContainer.low' : 'transparent' }}
                borderRadius={{ lg: 'surface' }}
                p={{ base: 0, lg: shown ? 6 : 0 }}
            >
                <Stack as="form" key={formGeneration} ref={formRef} onSubmit={handleCalculate} gap={3}>
                    <CultivarCombobox
                        label={t('calculator.cultivarLabel')}
                        value={form.cultivarName}
                        groups={cultivarGroups}
                        recentNames={recentNames}
                        onChange={handleCultivarSelect}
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
                    {/* Sempre renderizado, desabilitado quando intacto: um botão que só aparece com
                        o form sujo desloca tudo abaixo dele. */}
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

            {/* Fora da caixa de resultado: ela fica display none até haver resultado, e uma
                live region precisa já estar na árvore quando o texto muda. */}
            <Box role="status" srOnly>{announcement}</Box>

            <Box ref={resultRef} minW={0} display={shown ? 'block' : 'none'}>
                {shown && (
                    <SPVResult
                        result={shown.result}
                        formState={shown.form}
                        weightPerHectare={shown.form.weightPerHectare}
                        areaInput={areaInput}
                        onAreaChange={setAreaInput}
                        standards={standards}
                        onPdfDelivered={freezeHistory}
                        onAddToComparison={handleAddToComparison}
                        isComparisonFull={isComparisonFull}
                        stale={!result}
                        onRecalculate={handleCalculate}
                    />
                )}
            </Box>
        </Grid>
    )
}
