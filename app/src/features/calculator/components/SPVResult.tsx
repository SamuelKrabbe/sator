import { Box, Button, Stack, Text, useBreakpointValue } from '@chakra-ui/react'
import { motion } from 'motion/react'
import { lazy, Suspense, useState } from 'react'
import { formatCurrency, toDisplayFormat } from '@/utils/formatting'
import { parseNumber } from '@/utils/numbers'
import { useLanguage } from '@/i18n'
import { springs } from '@/theme/springs'
import { MetricRow } from '@/components/common'
import {
  type AreaResult,
  type FormState,
  type Result,
  NumericField
} from '@/features/calculator'
import type { StandardWithPms } from '@/features/standards'

// By path, not through the feature barrel: eager code imports the barrel, so
// resolving through it meant the dialog was already in the entry chunk and
// this lazy() deferred nothing.
const GeneratePdfDialog = lazy(() =>
  import("./GeneratePDFDialog")
  .then(module => ({ default: module.GeneratePdfDialog }))
);

// Chakra's Box already declares a `transition` style prop (CSS string) that
// collides with framer's `transition` prop (a spring/tween config object) —
// motion.create(Box) fails to typecheck with both in scope. A plain
// motion.div wrapper avoids the collision; the layout props that used to
// live on the animated element move to a plain Box child instead.
//
// Spec 5.3: mobile rises+fades on the expressive spatial spring; the sticky
// desktop column only fades (no layout shift, no scroll) on the standard
// effects spring — two different springs, not one reused for both.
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
    <motion.div style={{ flex }} whileTap={{ scale: 0.98 }} transition={pressTransition}>
      {children}
    </motion.div>
  )
}

interface SPVResultDisplayProps {
    result: Result;
    formState: FormState;
    weightPerHectare: string;
    standards: StandardWithPms[];
    onPdfDelivered?: () => void;
    onAddToComparison: (areaInput: string) => void;
    isComparisonFull: boolean;
}

export function SPVResult({ result, formState, weightPerHectare, standards, onPdfDelivered, onAddToComparison, isComparisonFull }: SPVResultDisplayProps) {
    const { t, locale, language } = useLanguage()
    const isThrow = formState.plantationMethod === 'throw'
    const unit = isThrow ? t('calculator.unitM2') : t('calculator.unitLinearM')
    const [areaInput, setAreaInput] = useState('')
    // lg+ shows the result as a sticky side column next to the form — fade
    // only there, no rise, no layout shift (spec 5.3).
    const isSideColumn = useBreakpointValue({ base: false, lg: true }) ?? false

    const investmentPerHaRaw = parseNumber(result.investmentPerHectare)
    const areaHa = parseNumber(areaInput)
    const validArea = !isNaN(areaHa) && areaHa > 0

    const currentAreaResult: AreaResult | null = validArea ? {
        areaHa,
        totalSeeds: Math.round(areaHa * parseNumber(weightPerHectare)),
        totalInvestment: areaHa * investmentPerHaRaw,
    } : null

    // The namesake value: pure viable seeds per unit is what the comparison
    // feature argues from, not the investment total — exactly one metric
    // headline per screen.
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

                <Stack gap={3}>
                    <MetricRow
                        label={t('calculator.pureSeedsPerUnit', { unit })}
                        value={toDisplayFormat(headlineValue, locale, 0, 1)}
                        emphasis
                    />
                    <MetricRow
                        label={t('calculator.establishedPlantsPerUnit', { unit })}
                        value={toDisplayFormat(
                            isThrow ? result.establishedPlantsPerM2 : result.establishedPlantsPerLinearM,
                            locale,
                            0,
                            1,
                        )}
                    />
                    <Box pt={3} borderTop="1px solid" borderColor="border">
                        <MetricRow
                            label={t('calculator.totalInvestmentPerHa')}
                            value={formatCurrency(result.investmentPerHectare, language)}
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
                                onChange={setAreaInput}
                                unit="ha"
                                onEnter="blur"
                            />
                        </Box>

                        {currentAreaResult && (
                            <Stack gap={2}>
                                <MetricRow
                                    label={t('calculator.totalSeeds')}
                                    value={currentAreaResult.totalSeeds.toLocaleString(locale, { maximumFractionDigits: 0 })}
                                    unit="Kg"
                                />
                                <MetricRow
                                    label={t('calculator.totalInvestment')}
                                    value={formatCurrency(currentAreaResult.totalInvestment, language)}
                                />
                            </Stack>
                        )}
                    </Box>

                    {/* Two long Portuguese labels ("Adicionar à comparação" / "Gerar
                        Relatório") don't fit side by side at 360px — stack them and
                        keep the primary action (PDF) last; from sm up there's room to
                        sit them in a row. */}
                    <Stack direction={{ base: 'column', sm: 'row' }} gap={2} pt={3} borderTop="1px solid" borderColor="border">
                        <Pressable flex="1">
                            <Button
                                width="100%"
                                size="sm"
                                variant="outline"
                                borderRadius="control"
                                disabled={isComparisonFull}
                                onClick={() => onAddToComparison(areaInput)}
                            >
                                {isComparisonFull ? t('comparison.limitReachedShort') : t('comparison.addButton')}
                            </Button>
                        </Pressable>
                        <Box flex="1.4">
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
            </Box>
        </motion.div>
    )
}
