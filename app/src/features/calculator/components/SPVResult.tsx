import { Box, Button, Stack, Text, useBreakpointValue } from '@chakra-ui/react'
import { motion } from 'motion/react'
import { lazy, Suspense } from 'react'
import { MdNotes } from 'react-icons/md'
import { formatCountValue, formatCurrency, formatMass, formatValue, toLocaleFormat } from '@/utils/formatting'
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
import type { CultivarDetailsResponse } from '@/features/cultivars'
import { formatRange } from '@/features/cultivars/components/formatRange'
import { sourceName } from '@/features/cultivars/components/detailsDisplay'
import { computeAreaResult } from '../utils/areaResult'
import { pureViableKgPerHectare } from '../utils/cultivarGuidance'
import { buildResultShareText } from '../utils/shareText'

import type { ClientData } from './GeneratePDFDialog';

// By path: eager code imports the barrel, so resolving through it left the dialog
// in the entry chunk and this lazy() deferred nothing.
const GeneratePdfDialog = lazy(() =>
  import("./GeneratePDFDialog")
  .then(module => ({ default: module.GeneratePdfDialog }))
);

// motion.create(Box) collides with Chakra's own transition prop, so a motion.div
// wraps it. Mobile rises on the spatial spring, desktop only fades.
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
    // tabIndex -1: motion gives a whileTap element tabindex 0, putting this div in
    // the Tab order ahead of the button, where Enter activates nothing.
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
    /** The cultivar's cached details, for the published seeding rate. */
    details?: CultivarDetailsResponse | null;
}

export function SPVResult({ result, formState, weightPerHectare, areaInput, onAreaChange, standards, onPdfDelivered, onAddToComparison, isComparisonFull, details }: SPVResultDisplayProps) {
    const { t, locale, language } = useLanguage()
    const seedingRate = details ? formatRange(details.seeding_rate_kg_spv_ha, t('cultivars.unitSeeding'), locale, t) : undefined
    const pureViableKg = seedingRate ? pureViableKgPerHectare(formState, weightPerHectare, language) : null
    const isThrow = formState.plantationMethod === 'throw'
    const unit = isThrow ? t('calculator.unitM2') : t('calculator.unitLinearM')
    // lg+ shows the result as a sticky side column next to the form — fade
    // only there, no rise, no layout shift (spec 5.3).
    const isSideColumn = useBreakpointValue({ base: false, lg: true }) ?? false

    const currentAreaResult = computeAreaResult(areaInput, weightPerHectare, result.investmentPerHectare, language)
    const recordNegotiation = useRecordNegotiation()

    // Built in the click, not ahead: navigator.share must run inside the gesture.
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

    // Pure viable seeds per unit is what the comparison argues from — one metric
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

                {/* The answer to a reverse calculation, so it reads before the figures it produced. */}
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
                    {/* The published rate is in pure viable seed, so this weight is shown in the same unit beside it. */}
                    {details && seedingRate && pureViableKg != null && (
                        <Box pt={3} borderTop="1px solid" borderColor="border">
                            <MetricRow
                                label={t('calculator.pureViableWeight')}
                                value={toLocaleFormat(pureViableKg, locale, 0, 1)}
                                unit={t('cultivars.unitSeeding')}
                            />
                            <Text textStyle="bodySm" color="muted">
                                {t('calculator.sourceRecommends', { source: sourceName(details, t), range: seedingRate })}
                            </Text>
                        </Box>
                    )}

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

                    {/* Stacked at every width, primary action (PDF) last: the card is a narrow side
                        column on desktop too, where a viewport breakpoint squeezed three into a row. */}
                    <Stack direction="column" gap={2} pt={3} borderTop="1px solid" borderColor="border">
                        <Pressable flex="1">
                            {/* Tonal, not outline: next to the solid PDF button an
                                outline read as disabled. */}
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
            </Box>
        </motion.div>
    )
}
