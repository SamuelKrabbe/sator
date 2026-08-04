import { Box, Button, Stack, Text, useBreakpointValue } from '@chakra-ui/react'
import { motion } from 'motion/react'
import { lazy, Suspense, useState } from 'react'
import { formatCurrency } from '@/utils/formatting'
import { parseNumber } from '@/utils/numbers'
import { useLanguage } from '@/i18n'
import { springs } from '@/theme/springs'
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
const entrySpring = springs.expressive.spatial.default
const entryTransition = {
  type: 'spring' as const,
  stiffness: entrySpring.stiffness,
  damping: entrySpring.damping,
  mass: entrySpring.mass,
}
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
    onAddToComparison: () => void;
}

export function SPVResult({ result, formState, weightPerHectare, standards, onPdfDelivered, onAddToComparison }: SPVResultDisplayProps) {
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
            transition={entryTransition}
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
                    <SPVResultRow
                        label={t('calculator.pureSeedsPerUnit', { unit })}
                        value={headlineValue}
                        isHeadline
                    />
                    <SPVResultRow
                        label={t('calculator.establishedPlantsPerUnit', { unit })}
                        value={isThrow ? result.establishedPlantsPerM2 : result.establishedPlantsPerLinearM}
                    />
                    <Box pt={3} borderTop="1px solid" borderColor="border">
                        <SPVResultRow
                            label={t('calculator.totalInvestmentPerHa')}
                            value={formatCurrency(result.investmentPerHectare, language)}
                            isTotal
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
                                <SPVResultRow
                                    label={t('calculator.totalSeeds')}
                                    value={currentAreaResult.totalSeeds.toLocaleString(locale, { maximumFractionDigits: 0 })}
                                    unit="Kg"
                                    isTotal
                                />
                                <SPVResultRow
                                    label={t('calculator.totalInvestment')}
                                    value={formatCurrency(currentAreaResult.totalInvestment, language)}
                                    isTotal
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
                                onClick={onAddToComparison}
                            >
                                {t('comparison.addButton')}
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

interface SPVResultRowProps {
    label: string;
    value: string | number;
    unit?: string;
    isTotal?: boolean;
    isHeadline?: boolean;
}

function SPVResultRow({ label, value, unit = "", isTotal = false, isHeadline = false }: SPVResultRowProps) {
    return (
        <Stack direction="row" justify="space-between" alignItems="center" gap={2}>
            <Text textStyle="label" color="muted" minW={0} whiteSpace="normal">
                {label}
            </Text>
            <Text
                textStyle={isHeadline ? 'metric' : 'body'}
                color="text"
                fontWeight={isTotal && !isHeadline ? 'semibold' : undefined}
                whiteSpace="nowrap"
                flexShrink={0}
            >
                {value} {unit}
            </Text>
        </Stack>
    )
}
