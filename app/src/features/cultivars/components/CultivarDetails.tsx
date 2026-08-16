import React, { memo, useMemo, useEffect, useRef, useState } from 'react';
import {
    Box,
    Stack,
    VStack,
    HStack,
    Flex,
    Text,
    Grid,
    Drawer,
    Portal,
    Button,
    IconButton,
    Separator,
} from '@chakra-ui/react';
import { MdImage } from 'react-icons/md';
import { localizedText, useCultivars } from '@/features/cultivars';
import { useLanguage, type DictKey } from '@/i18n';
import { toaster, useColorMode } from '@/components/ui';
import { ErrorState, LoadingState } from '@/components/common';
import { shareOrDownloadFile, sanitizeForFilename } from '@/lib/share';
import { useSheetDragDismiss } from './useSheetDragDismiss';
import { buildCultivarSpecsImageBlob } from './exportCultivarSpecsImage';

declare const __APP_NAME__: string

interface CultivarDetailsProps {
    selectedCultivarId: string | null;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
}

// Semantic role names, not hexes — resolved by Chakra like any other
// color/bg prop. Each level also names its container pair, so the badge is
// tinted from the same role as the dots it labels.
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
                {/* A tonal badge, not loose coloured caps: the level is a value
                    like the dots below it, and bare red text on a white row
                    reads as an error message instead. */}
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
                        bg={i < safeValue ? color : "border"}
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
    const { cultivars, details, isLoading, error, setCultivarId } = useCultivars();
    const [isExporting, setIsExporting] = useState(false);
    const [isScrolled, setIsScrolled] = useState(false);
    const specsRef = useRef<HTMLDivElement>(null);
    const bodyRef = useRef<HTMLDivElement>(null);
    const sheetRef = useRef<HTMLDivElement>(null);

    const { dragY, isDragging, dragHandlers } = useSheetDragDismiss({
        scrollRef: bodyRef,
        sheetRef,
        onDismiss: () => onOpenChange(false),
    });

    useEffect(() => {
        setCultivarId(selectedCultivarId);
    }, [selectedCultivarId, setCultivarId]);

    // The body remounts scrolled to the top for each cultivar; the header would
    // otherwise keep a rule it no longer needs.
    useEffect(() => {
        if (!isOpen) setIsScrolled(false);
    }, [isOpen]);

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

            await shareOrDownloadFile({
                blob,
                filename,
                mimeType: 'image/png',
                shareTitle: t('cultivars.exportImageShareTitle', { appName: __APP_NAME__, cultivar: cultivarName }),
                shareText: t('cultivars.exportImageShareText', { appName: __APP_NAME__, cultivar: cultivarName }),
            });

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
        <Drawer.Root
            open={isOpen}
            onOpenChange={(e) => onOpenChange(e.open)}
            placement="bottom"
            size="full"
            closeOnEscape={true}
        >
            <Portal>
                <Drawer.Backdrop />
                <Drawer.Positioner>
                    <Drawer.Content
                        ref={sheetRef}
                        mt="max(env(safe-area-inset-top), 16px)"
                        h="calc(100dvh - max(env(safe-area-inset-top), 16px))"
                        pb="env(safe-area-inset-bottom)"
                        pl="env(safe-area-inset-left)"
                        pr="env(safe-area-inset-right)"
                        borderTopRadius="sheet"
                        overflow="hidden"
                        {...dragHandlers}
                        style={{
                            transform: dragY ? `translate3d(0, ${dragY}px, 0)` : undefined,
                            // The sheet tracks the finger with no transition — one
                            // here would make it lag — and only eases on release,
                            // decelerating into its resting position.
                            transition: isDragging
                                ? 'none'
                                : 'transform var(--chakra-durations-standard) var(--chakra-easings-m3EmphasizedDecelerate)',
                        }}
                    >
                        {/* The strip of backdrop above the sheet is what makes it
                            read as a sheet and not a page, but on its own it is
                            just a dark band. The grabber names the gesture that
                            band implies.

                            touchAction "none" is what makes that gesture actually
                            work on a phone: anywhere the browser is allowed to
                            scroll, it can claim a drag mid-gesture and cancel the
                            pointer, which looked like the sheet twitching and
                            snapping back. */}
                        <Box
                            pt={2}
                            pb={1}
                            bg="surface"
                            flexShrink={0}
                            display="flex"
                            justifyContent="center"
                            touchAction="none"
                        >
                            <Box w="36px" h="4px" borderRadius="full" bg="border" />
                        </Box>

                        {/* The rule under the title earns its place only once
                            content scrolls beneath it — M3's on-scroll app bar. */}
                        <Drawer.Header
                            // Part of the drag zone: the title area is the
                            // natural place to pull a sheet from, and nothing
                            // here scrolls.
                            touchAction="none"
                            pt={2}
                            pb={6}
                            px={6}
                            borderBottomWidth="1px"
                            borderColor={isScrolled ? 'border' : 'transparent'}
                            transition="border-color var(--chakra-durations-quick) var(--chakra-easings-m3Standard)"
                            bg="surface"
                        >
                            <HStack justify="space-between" w="full">
                                <VStack align="start" gap={1}>
                                    <Drawer.Title>
                                        <Text textStyle="pageTitle" color="text">
                                            {selectedCultivar?.name ?? '—'}
                                        </Text>
                                    </Drawer.Title>
                                    <Text textStyle="body" color="muted">
                                        {t('cultivars.detailsSubtitle')}
                                    </Text>
                                </VStack>
                                <HStack gap={1}>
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
                                </HStack>
                            </HStack>
                        </Drawer.Header>

                        <Drawer.Body
                            ref={bodyRef}
                            p={0}
                            bg="surface"
                            overflowY="auto"
                            // Keeps a drag that starts at the top from bouncing the
                            // page behind the sheet instead of moving the sheet,
                            // and limits what the browser may claim here to a
                            // vertical pan.
                            overscrollBehavior="contain"
                            touchAction="pan-y"
                            onScroll={(e) => setIsScrolled(e.currentTarget.scrollTop > 0)}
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
                                <Stack ref={specsRef} gap={0} maxW="1200px" mx="auto">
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
                                            gap={6}
                                            divideX={{ md: '1px' }}
                                            divideColor={{ md: 'border' }}
                                        >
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
                                                <DetailRow label={t('cultivars.height')} value={t('cultivars.rangeCm', { lower: details.height_cm?.lower ?? '', upper: details.height_cm?.upper ?? '' })} />
                                                <DetailRow label={t('cultivars.rainfall')} value={t('cultivars.rainfallAbove', { value: details.rainfall_min_mm ?? '' })} />
                                                <DetailRow label={t('cultivars.protein')} value={t('cultivars.rangePercent', { lower: details.dry_matter_protein_percent?.lower ?? '', upper: details.dry_matter_protein_percent?.upper ?? '' })} />
                                                <DetailRow label={t('cultivars.sowingDepth')} value={t('cultivars.rangeCm', { lower: details.sowing_depth_cm?.lower ?? '', upper: details.sowing_depth_cm?.upper ?? '' })} />
                                                <DetailRow label={t('cultivars.forageProduction')} value={t('cultivars.rangeTonMsHaYear', { lower: details.forage_production_ton_ms_ha_year?.lower ?? '', upper: details.forage_production_ton_ms_ha_year?.upper ?? '' })} />
                                            </Stack>
                                        </Grid>
                                    </Box>
                                    <Box px={4} py={3} borderTopWidth="1px" borderColor="border">
                                        <HStack justify="space-between" align="center" w="full">
                                            <HStack gap={2} opacity={0.5}>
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
                        </Drawer.Body>

                        <Drawer.Footer
                            px={6}
                            py={3}
                            pb="calc(env(safe-area-inset-bottom) + 0.75rem)"
                            borderTopWidth="1px"
                            borderColor="border"
                            bg="surface"
                        >
                            {/* Closing a read-only sheet destroys nothing, so it
                                is not a danger action — red here only competed
                                with the indicator levels for the same meaning. */}
                            <Button
                                onClick={() => onOpenChange(false)}
                                width="full"
                                size="md"
                                color="primary"
                                variant="ghost"
                            >
                                {t('common.close')}
                            </Button>
                        </Drawer.Footer>
                    </Drawer.Content>
                </Drawer.Positioner>
            </Portal>
        </Drawer.Root>
    );
}
