import { Box, Button, Stack, Text, useBreakpointValue } from '@chakra-ui/react'
import { motion } from 'motion/react'
import { lazy, Suspense } from 'react'
import { MdNotes } from 'react-icons/md'
import { formatCountValue, formatCurrency, formatMass, formatValue } from '@/utils/formatting'
import { parseCalculatedNumber } from '@/utils/numbers'
import { useLanguage } from '@/i18n'
import { springs } from '@/theme/springs'
import { MetricRow } from '@/components/common'
import { useRecordNegotiation } from '@/features/negotiations'
import { shareOrCopyText } from '@/lib/share'
import {
  type FormState,
  type Result,
  NumericField
} from '@/features/calculator'
import type { StandardWithPms } from '@/features/standards'
import { computeAreaResult } from '../utils/areaResult'
import { buildResultShareText } from '../utils/shareText'

import type { ClientData } from './GeneratePDFDialog';

// Por caminho: código eager importa o barrel, e resolver por ele deixava o diálogo no
// chunk de entrada e este lazy() não adiava nada.
const GeneratePdfDialog = lazy(() =>
  import("./GeneratePDFDialog")
  .then(module => ({ default: module.GeneratePdfDialog }))
);

// motion.create(Box) colide com a prop transition do próprio Chakra, então uma motion.div
// o envolve. No mobile sobe na mola espacial; no desktop só aparece em fade.
const toTransition = (spring: { stiffness: number; damping: number; mass: number }) => ({
  type: 'spring' as const,
  stiffness: spring.stiffness,
  damping: spring.damping,
  mass: spring.mass,
})
const entryTransitionMobile = toTransition(springs.expressive.spatial.default)
const entryTransitionDesktop = toTransition(springs.standard.effects.default)
const pressSpring = springs.standard.spatial.fast
const pressTransition = {
  type: 'spring' as const,
  stiffness: pressSpring.stiffness,
  damping: pressSpring.damping,
  mass: pressSpring.mass,
}

function Pressable({ flex, children }: { flex?: string; children: React.ReactNode }) {
  return (
    // tabIndex -1: o motion dá tabindex 0 a um elemento com whileTap, pondo esta div na
    // ordem de Tab antes do botão, onde o Enter não ativa nada.
    <motion.div tabIndex={-1} style={{ flex }} whileTap={{ scale: 0.98 }} transition={pressTransition}>
      {children}
    </motion.div>
  )
}

interface SPVResultDisplayProps {
    result: Result;
    formState: FormState;
    weightPerHectare: string;
    areaInput: string;
    onAreaChange: (value: string) => void;
    standards: StandardWithPms[];
    onPdfDelivered?: (client: ClientData) => void;
    onAddToComparison: () => void;
    isComparisonFull: boolean;
    /** O form mudou depois deste cálculo: os números ficam à vista, esmaecidos e sem ação. */
    stale?: boolean;
    onRecalculate?: () => void;
}

export function SPVResult({ result, formState, weightPerHectare, areaInput, onAreaChange, standards, onPdfDelivered, onAddToComparison, isComparisonFull, stale = false, onRecalculate }: SPVResultDisplayProps) {
    const { t, locale, language } = useLanguage()
    const isThrow = formState.plantationMethod === 'throw'
    const unit = isThrow ? t('calculator.unitM2') : t('calculator.unitLinearM')
    // No lg+ o resultado é uma coluna lateral sticky ao lado do form: ali só fade, sem
    // subida nem deslocamento de layout.
    const isSideColumn = useBreakpointValue({ base: false, lg: true }) ?? false

    const currentAreaResult = computeAreaResult(areaInput, weightPerHectare, result.investmentPerHectare, language)
    const recordNegotiation = useRecordNegotiation()

    // Montado no clique, não antes: navigator.share precisa rodar dentro do gesto.
    const handleShare = () => {
        const standardName =
            formState.cultivarStandard === 'other'
                ? t('calculator.standardOther')
                : (standards.find((standard) => standard.id === formState.cultivarStandard)?.name ?? '')
        const areaHa = currentAreaResult ? currentAreaResult.areaHa : null
        void shareOrCopyText(
            buildResultShareText({ form: formState, result, standardName, areaHa, t, language, locale }),
            { copied: t('common.summaryCopied'), failed: t('common.copyFailed') },
        ).then((delivery) => {
            if (!delivery) return
            recordNegotiation({
                kind: 'calculation',
                format: 'summary',
                delivery,
                entries: [{ form: formState, result, standardName, areaHa }],
            })
        })
    }

    // Sementes puras viáveis por unidade é a base do argumento da comparação: uma métrica
    // de destaque por tela.
    const headlineValue = isThrow ? result.pureAndViableSeedsPerM2 : result.pureAndViableSeedsPerLinearM

    return (
        <motion.div
            initial={{ opacity: 0, y: isSideColumn ? 0 : 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={isSideColumn ? entryTransitionDesktop : entryTransitionMobile}
        >
            <Box
                mt={{ base: 6, lg: 0 }}
                bg="surfaceContainer.low"
                borderWidth="1px"
                borderColor="border"
                borderRadius="surface"
                overflow="hidden"
                height={{ lg: 'fit-content' }}
                position={{ lg: 'sticky' }}
                top={{ lg: 4 }}
                p={4}
            >
                <Text textStyle="cardTitle" color="text" mb={4}>
                    {t('calculator.resultsTitle')}
                </Text>

                {stale && (
                    <Stack
                        data-testid="stale-result-notice"
                        gap={3}
                        bg="warningContainer"
                        color="onWarningContainer"
                        borderRadius="control"
                        p={3}
                        mb={4}
                    >
                        <Text textStyle="body">{t('calculator.staleResult')}</Text>
                        <Button
                            size="md"
                            minH={12}
                            width="full"
                            bg="primary"
                            color="onPrimary"
                            fontWeight="semibold"
                            borderRadius="control"
                            _active={{ bg: 'primary.active' }}
                            onClick={onRecalculate}
                        >
                            {t('calculator.recalculate')}
                        </Button>
                    </Stack>
                )}

                {/* inert tira os números velhos do toque e do Tab: compartilhar ou gerar PDF deles
                    entregaria um cálculo que o form já não diz. */}
                <motion.div
                    data-testid="result-content"
                    inert={stale}
                    animate={{ opacity: stale ? 0.38 : 1 }}
                    transition={entryTransitionDesktop}
                >
                    {/* A resposta de um cálculo reverso, então vem antes dos números que a produziram. */}
                    {formState.quantityMode === 'target' && (
                        <Box bg="primaryContainer" color="onPrimaryContainer" borderRadius="control" px={3} py={2} mb={4}>
                            <Text textStyle="body" fontWeight="semibold">
                                {t('calculator.requiredWeight', { value: formatValue(weightPerHectare, locale, language) })}
                            </Text>
                        </Box>
                    )}

                    <Stack gap={3}>
                        <MetricRow
                            label={t('calculator.pureSeedsPerUnit', { unit })}
                            value={formatCountValue(parseCalculatedNumber(headlineValue), locale)}
                            emphasis
                        />
                        <MetricRow
                            label={t('calculator.establishedPlantsPerUnit', { unit })}
                            value={formatCountValue(
                                parseCalculatedNumber(isThrow ? result.establishedPlantsPerM2 : result.establishedPlantsPerLinearM),
                                locale,
                            )}
                        />
                        <Box pt={3} borderTop="1px solid" borderColor="border">
                            <MetricRow
                                label={t('calculator.totalInvestmentPerHa')}
                                value={formatCurrency(parseCalculatedNumber(result.investmentPerHectare), language)}
                            />
                        </Box>

                        <Box pt={3} borderTop="1px solid" borderColor="border">
                            <Text textStyle="label" color="muted" mb={3}>
                                {t('calculator.calculateForArea')}
                            </Text>
                            <Box mb={3}>
                                <NumericField
                                    label={t('calculator.areaLabel')}
                                    placeholder={t('calculator.valuePlaceholder')}
                                    value={areaInput}
                                    onChange={onAreaChange}
                                    unit="ha"
                                    onEnter="blur"
                                />
                            </Box>

                            {currentAreaResult && (
                                <Stack gap={2}>
                                    <MetricRow
                                        label={t('calculator.totalSeeds')}
                                        value={formatMass(currentAreaResult.totalSeeds, locale)}
                                        unit="kg"
                                    />
                                    <MetricRow
                                        label={t('calculator.totalInvestment')}
                                        value={formatCurrency(currentAreaResult.totalInvestment, language)}
                                    />
                                </Stack>
                            )}
                        </Box>

                        {/* Empilhado em toda largura, ação principal (PDF) por último: no desktop o card
                            também é coluna lateral estreita, onde um breakpoint de viewport espremia três numa linha. */}
                        <Stack direction="column" gap={2} pt={3} borderTop="1px solid" borderColor="border">
                            <Pressable flex="1">
                                {/* Tonal, não outline: ao lado do botão sólido de PDF, um outline parecia
                                    desabilitado. */}
                                <Button
                                    width="100%"
                                    size="md"
                                    minH={12}
                                    bg="secondaryContainer"
                                    color="onSecondaryContainer"
                                    fontWeight="semibold"
                                    borderRadius="control"
                                    _hover={{ bg: { _light: 'pasture.200', _dark: 'pasture.700' } }}
                                    _active={{ bg: { _light: 'pasture.300', _dark: 'pasture.900' } }}
                                    disabled={isComparisonFull}
                                    onClick={onAddToComparison}
                                >
                                    {isComparisonFull ? t('comparison.limitReachedShort') : t('comparison.addButton')}
                                </Button>
                            </Pressable>
                            <Stack direction="row" gap={2} minW={0}>
                                <Pressable flex="1">
                                    <Button
                                        width="100%"
                                        size="md"
                                        minH={12}
                                        px={3}
                                        bg="secondaryContainer"
                                        color="onSecondaryContainer"
                                        fontWeight="semibold"
                                        borderRadius="control"
                                        _hover={{ bg: { _light: 'pasture.200', _dark: 'pasture.700' } }}
                                        _active={{ bg: { _light: 'pasture.300', _dark: 'pasture.900' } }}
                                        onClick={handleShare}
                                    >
                                        <MdNotes />
                                        {t('common.sendSummary')}
                                    </Button>
                                </Pressable>
                                <Box flex="1" minW={0}>
                                    <Suspense fallback={null}>
                                        <GeneratePdfDialog
                                            spvResult={result}
                                            spvFormState={formState}
                                            spvAreaResult={currentAreaResult}
                                            standards={standards}
                                            onPdfDelivered={onPdfDelivered}
                                        />
                                    </Suspense>
                                </Box>
                            </Stack>
                        </Stack>
                    </Stack>
                </motion.div>
            </Box>
        </motion.div>
    )
}
