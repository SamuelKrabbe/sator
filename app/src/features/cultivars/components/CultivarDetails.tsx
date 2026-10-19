import React, { memo, useMemo, useEffect, useRef, useState } from 'react';
import {
    Box,
    Button,
    Stack,
    HStack,
    Flex,
    Text,
    Grid,
    IconButton,
    Separator,
} from '@chakra-ui/react';
import { useNavigate } from 'react-router-dom';
import { MdImage } from 'react-icons/md';
import { localizedText, useCultivars } from '@/features/cultivars';
import { openInCalculator } from '@/features/calculator/utils/calculatorLoad';
import { useLanguage, type DictKey } from '@/i18n';
import { toaster, useColorMode } from '@/components/ui';
import { BottomSheet, ErrorState, LoadingState } from '@/components/common';
import { shareOrDownloadFile, sanitizeForFilename } from '@/lib/share';
import { buildCultivarSpecsImageBlob } from './exportCultivarSpecsImage';
import { formatRange } from './formatRange';

declare const __APP_NAME__: string

interface CultivarDetailsProps {
    selectedCultivarId: string | null;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
}

// Role names, not hexes, so the badge is tinted from the same role as its dots.
const getIndicatorLevelKey = (
    value: number | null | undefined
): { key: DictKey; color: string; badgeBg: string; badgeFg: string } => {
    if (value == null) {
        return { key: 'cultivars.levelNA', color: 'muted', badgeBg: 'surfaceContainer.high', badgeFg: 'muted' };
    }
    if (value >= 15) {
        return { key: 'cultivars.levelHigh', color: 'success', badgeBg: 'successContainer', badgeFg: 'onSuccessContainer' };
    }
    if (value >= 10) {
        return { key: 'cultivars.levelMedium', color: 'warning', badgeBg: 'warningContainer', badgeFg: 'onWarningContainer' };
    }
    return { key: 'cultivars.levelLow', color: 'danger', badgeBg: 'dangerContainer', badgeFg: 'onDangerContainer' };
};

const IndicatorBar = memo(({ label, value }: { label: string; value: number | null | undefined }) => {
    const { t } = useLanguage();
    const safeValue = value ?? 0;
    const { key: levelKey, color, badgeBg, badgeFg } = getIndicatorLevelKey(value);
    const levelLabel = t(levelKey);

    return (
        <Box>
            <HStack justify="space-between" alignItems="center" gap={3} mb={2}>
                <Text textStyle="body" color="text">{label}</Text>
                {/* A tonal badge: the level is a value like the dots below, and bare red text
                    on a white row reads as an error message. */}
                <Box
                    px={2}
                    py="2px"
                    flexShrink={0}
                    borderRadius="indicator"
                    bg={badgeBg}
                >
                    <Text textStyle="label" color={badgeFg} textTransform="uppercase">
                        {levelLabel}
                    </Text>
                </Box>
            </HStack>
            <Box display="grid" gridTemplateColumns="repeat(20, 1fr)" gap="3px" height="14px">
                {Array.from({ length: 20 }).map((_, i) => (
                    <Box
                        key={i}
                        height="100%"
                        borderRadius="full"
                        // Empty segments are hollow rings in `outline` (3:1 on the card): a
                        // solid `border` track vanished, and with it the "out of 20" scale.
                        bg={i < safeValue ? color : "transparent"}
                        border="2px solid"
                        borderColor={i < safeValue ? color : "outline"}
                        transition="background-color 0.2s"
                        style={{ transitionDelay: `${i * 20}ms` }}
                    />
                ))}
            </Box>
        </Box>
    );
});

const SectionHeader = memo(({ children }: { children: React.ReactNode }) => (
    <Text textStyle="sectionTitle" color="text" mb={6}>
        {children}
    </Text>
));

const DetailRow = memo(({ label, value }: { label: string; value: string | null | undefined }) => (
    <Box py={4}>
        <Text textStyle="label" color="muted" mb={2} textTransform="uppercase">
            {label}
        </Text>
        <Text textStyle="body" color="text">
            {value ?? '—'}
        </Text>
    </Box>
));

export function CultivarDetails({ selectedCultivarId, isOpen, onOpenChange }: CultivarDetailsProps) {
    const { t, language } = useLanguage();
    const { colorMode } = useColorMode();
    const navigate = useNavigate();
    const { cultivars, details, isLoading, error, setCultivarId } = useCultivars();
    const [isExporting, setIsExporting] = useState(false);
    const specsRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        setCultivarId(selectedCultivarId);
    }, [selectedCultivarId, setCultivarId]);


    const selectedCultivar = useMemo(
        () => cultivars.find((c) => c.id === selectedCultivarId),
        [cultivars, selectedCultivarId]
    );

    const handleExportImage = async () => {
        if (!specsRef.current || !details) return;

        const cultivarName = selectedCultivar?.name ?? t('pdf.cultivarFilenameFallback');

        try {
            setIsExporting(true);

            const blob = await buildCultivarSpecsImageBlob({
                specsElement: specsRef.current,
                cultivarName,
                subtitle: t('cultivars.detailsSubtitle'),
                isDark: colorMode === 'dark',
            });

            const filename = `${sanitizeForFilename(__APP_NAME__)}_${sanitizeForFilename(cultivarName)}_specs.png`;

            const outcome = await shareOrDownloadFile({
                blob,
                filename,
                mimeType: 'image/png',
                shareTitle: t('cultivars.exportImageShareTitle', { appName: __APP_NAME__, cultivar: cultivarName }),
                shareText: t('cultivars.exportImageShareText', { appName: __APP_NAME__, cultivar: cultivarName }),
            });
            // A dismissed share sheet delivered nothing, so there is nothing to confirm.
            if (outcome === 'cancelled') return;

            toaster.create({
                title: t('cultivars.exportImageSuccessToast'),
                type: 'success',
                duration: 3000,
                closable: true,
            });
        } catch (error) {
            toaster.create({
                title: t('cultivars.exportImageErrorToast'),
                description: t('common.tryAgain'),
                type: 'error',
                duration: 4000,
                closable: true,
            });
            console.error(error);
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <BottomSheet
            open={isOpen}
            onOpenChange={onOpenChange}
            title={selectedCultivar?.name ?? '—'}
            subtitle={t('cultivars.detailsSubtitle')}
            actions={
                <IconButton
                    aria-label={t('cultivars.exportImageAriaLabel')}
                    size="md"
                    variant="ghost"
                    borderRadius="full"
                    color="primary"
                    _hover={{ bg: 'border' }}
                    loading={isExporting}
                    disabled={!details || isExporting}
                    onClick={handleExportImage}
                >
                    <MdImage />
                </IconButton>
            }
            footer={
                <Button
                    width="full"
                    size="md"
                    bg="primary"
                    color="onPrimary"
                    textStyle="label"
                    borderRadius="control"
                    _active={{ bg: 'primary.active' }}
                    disabled={!selectedCultivar}
                    onClick={() => selectedCultivar && openInCalculator(navigate, { kind: 'cultivar', cultivarName: selectedCultivar.name })}
                >
                    {t('cultivars.calculateWith')}
                </Button>
            }
            // Every section below pads itself; the shell's gutters would double them.
            bodyProps={{ p: 0 }}
            contentMaxW="1200px"
        >
            {isLoading ? (
                <Box p={6}>
                    <LoadingState rows={4} />
                </Box>
            ) : error ? (
                <ErrorState message={t('cultivars.loadFailedBody')} />
            ) : !details ? (
                <Flex justify="center" align="center" h="200px">
                    <Text textStyle="body" color="muted">{t('cultivars.noDetails')}</Text>
                </Flex>
            ) : (
                <Stack ref={specsRef} gap={0}>
                    <Box p={6}>
                        <SectionHeader>{t('cultivars.performanceIndicators')}</SectionHeader>
                        <Stack gap={6}>
                            <IndicatorBar label={t('cultivars.soilFertility')} value={details.ind_soil_fertility} />
                            <IndicatorBar label={t('cultivars.digestibility')} value={details.ind_digestibility} />
                            <IndicatorBar label={t('cultivars.palatability')} value={details.ind_palatability} />
                            <IndicatorBar label={t('cultivars.droughtTolerance')} value={details.ind_drought_tolerance} />
                            <IndicatorBar label={t('cultivars.coldTolerance')} value={details.ind_cold_tolerance} />
                            <IndicatorBar label={t('cultivars.spittlebugTolerance')} value={details.ind_spittlebug_tolerance} />
                        </Stack>
                    </Box>

                    <Separator />

                    <Box p={6}>
                        <SectionHeader>{t('cultivars.technicalSpecs')}</SectionHeader>
                        <Grid
                            templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)' }}
                            gap={{ base: 0, md: 6 }}
                            divideX={{ md: '1px' }}
                            divideColor={{ md: 'border' }}
                        >
                            {/* Two columns, two children: one Stack under a two-column
                                grid left the whole right half of a wide sheet empty. */}
                            <Stack gap={0} divideY="1px" divideColor="border">
                                <DetailRow label={t('cultivars.growthForm')} value={localizedText(details.growth_form, language)} />
                                <DetailRow label={t('cultivars.usage')} value={localizedText(details.usage, language)} />
                                <DetailRow
                                    label={t('cultivars.growthCycle')}
                                    value={details.growth_cycle
                                        ? t(details.growth_cycle === 'anual'
                                            ? 'cultivars.growthCycleAnnual'
                                            : 'cultivars.growthCyclePerennial')
                                        : undefined}
                                />
                                <DetailRow label={t('cultivars.height')} value={formatRange(details.height_cm, 'cm', t)} />
                            </Stack>
                            {/* Stacked on a phone the halves read as one list, so the seam gets a rule, not a gap. */}
                            <Stack gap={0} divideY="1px" divideColor="border" pl={{ md: 6 }} borderTopWidth={{ base: '1px', md: 0 }} borderColor="border">
                                <DetailRow label={t('cultivars.rainfall')} value={details.rainfall_min_mm != null ? t('cultivars.rainfallAbove', { value: details.rainfall_min_mm }) : undefined} />
                                <DetailRow label={t('cultivars.protein')} value={formatRange(details.dry_matter_protein_percent, 'percent', t)} />
                                <DetailRow label={t('cultivars.sowingDepth')} value={formatRange(details.sowing_depth_cm, 'cm', t)} />
                                <DetailRow label={t('cultivars.forageProduction')} value={formatRange(details.forage_production_ton_ms_ha_year, 'tonMsHaYear', t)} />
                            </Stack>
                        </Grid>
                    </Box>
                    <Box px={4} py={3} borderTopWidth="1px" borderColor="border">
                        <HStack justify="space-between" align="center" w="full">
                            <HStack gap={2}>
                                <Text textStyle="label" color="muted">{t('cultivars.source')}</Text>
                                <Text textStyle="label" color="muted">EMBRAPA</Text>
                            </HStack>
                            <HStack gap={4} opacity={0.6}>
                                <img
                                    src="/logos/embrapa/embrapa_28.svg"
                                    alt="EMBRAPA"
                                    loading="lazy"
                                    style={{ height: "28px", width: "auto" }}
                                />
                                <img
                                    src="/logos/unipasto/unipasto_28.svg"
                                    alt="Unipasto"
                                    loading="lazy"
                                    style={{ height: "28px", width: "auto" }}
                                />
                            </HStack>
                        </HStack>
                    </Box>
                </Stack>
            )}
        </BottomSheet>
    );
}
