import React, { memo, useMemo, useEffect, useRef, useState } from 'react';
import {
    Box,
    Stack,
    VStack,
    HStack,
    Text,
    Grid,
    Drawer,
    Portal,
    Button,
    IconButton,
    Separator,
    Spinner,
} from '@chakra-ui/react';
import { LuImageDown } from 'react-icons/lu';
import { useCultivars } from '@/features/cultivars';
import { useLanguage, type DictKey } from '@/i18n';
import { toaster, useColorMode } from '@/components/ui';
import { shareOrDownloadFile, sanitizeForFilename } from '@/lib/share';

declare const __APP_NAME__: string

interface CultivarDetailsProps {
    selectedCultivarId: string | null;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
}

// Swipe-to-dismiss tuning, modeled after iOS sheets: a downward drag anywhere on
// the sheet closes it, except over the scrollable body while it's mid-scroll —
// there it only converts into a dismiss once the body hits its scroll-top boundary.
const DRAG_COMMIT_THRESHOLD_PX = 8;
// Real devices (iOS Safari especially) commonly report scrollTop as a small
// fractional or slightly-negative value during elastic/sub-pixel scroll
// settling, not an exact 0 — a strict "<= 0" check can miss "already at top".
const SCROLL_TOP_EPSILON_PX = 1;
const CLOSE_DISTANCE_RATIO = 0.2;
const CLOSE_VELOCITY_PX_MS = 0.5;
const SNAP_TRANSITION = 'transform 240ms cubic-bezier(0.32, 0.72, 0, 1)';

interface DragState {
    startY: number;
    startedOverBody: boolean;
    dragging: boolean;
    dragBaseY: number;
    sheetHeight: number;
    lastY: number;
    lastT: number;
    velocity: number;
}

const getIndicatorLevelKey = (value: number | null | undefined): { key: DictKey; color: string } => {
    if (value == null) return { key: 'cultivars.levelNA', color: '#9ca3af' };
    if (value >= 15) return { key: 'cultivars.levelHigh', color: '#22c55e' };
    if (value >= 10) return { key: 'cultivars.levelMedium', color: '#eab308' };
    return { key: 'cultivars.levelLow', color: '#ef4444' };
};

const IndicatorBar = memo(({ label, value }: { label: string; value: number | null | undefined }) => {
    const { t } = useLanguage();
    const safeValue = value ?? 0;
    const { key: levelKey, color } = getIndicatorLevelKey(value);
    const levelLabel = t(levelKey);

    return (
        <Box>
            <HStack justify="space-between" alignItems="baseline" mb={2}>
                <Text fontSize="sm" fontWeight="medium" color="text">{label}</Text>
                <Text fontSize="xs" fontWeight="semibold" color={color} textTransform="uppercase">
                    {levelLabel}
                </Text>
            </HStack>
            <Box display="grid" gridTemplateColumns="repeat(20, 1fr)" gap="3px" height="14px">
                {Array.from({ length: 20 }).map((_, i) => (
                    <Box
                        key={i}
                        height="100%"
                        borderRadius="2px"
                        bg={i < safeValue ? color : { _light: 'gray.200', _dark: 'gray.700' }}
                        transition="background-color 0.2s"
                        style={{ transitionDelay: `${i * 20}ms` }}
                    />
                ))}
            </Box>
        </Box>
    );
});

const SectionHeader = memo(({ children }: { children: React.ReactNode }) => (
    <Text fontSize="lg" fontWeight="600" color="text" letterSpacing="-0.01em" mb={5}>
        {children}
    </Text>
));

const DetailRow = memo(({ label, value }: { label: string; value: string | null | undefined }) => (
    <Box py={3.5}>
        <Text fontSize="xs" color="muted" mb={1.5} textTransform="uppercase" letterSpacing="wider" fontWeight="500">
            {label}
        </Text>
        <Text fontSize="sm" color="text" fontWeight="500" lineHeight="1.5">
            {value ?? '—'}
        </Text>
    </Box>
));

export function CultivarDetails({ selectedCultivarId, isOpen, onOpenChange }: CultivarDetailsProps) {
    const { t } = useLanguage();
    const { colorMode } = useColorMode();
    const { cultivars, details, isLoading, setCultivarId } = useCultivars();
    const [isExporting, setIsExporting] = useState(false);
    const specsRef = useRef<HTMLDivElement>(null);
    const sheetRef = useRef<HTMLDivElement>(null);
    const bodyRef = useRef<HTMLDivElement>(null);
    const dragRef = useRef<DragState | null>(null);
    const suppressClickRef = useRef(false);

    useEffect(() => {
        setCultivarId(selectedCultivarId);
    }, [selectedCultivarId, setCultivarId]);

    const handleSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        dragRef.current = {
            startY: e.clientY,
            startedOverBody: bodyRef.current?.contains(e.target as Node) ?? false,
            dragging: false,
            dragBaseY: 0,
            sheetHeight: sheetRef.current?.getBoundingClientRect().height ?? 0,
            lastY: e.clientY,
            lastT: e.timeStamp,
            velocity: 0,
        };
    };

    const handleSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current;
        if (!drag) return;
        const deltaY = e.clientY - drag.startY;
        const incrementalDeltaY = e.clientY - drag.lastY;

        if (!drag.dragging) {
            const scrollTop = bodyRef.current?.scrollTop ?? 0;
            const committing =
                deltaY > DRAG_COMMIT_THRESHOLD_PX && (!drag.startedOverBody || scrollTop <= SCROLL_TOP_EPSILON_PX);

            if (!committing) {
                // Native scrolling is disabled on this whole surface (touchAction="none"
                // below) so the drag-to-dismiss gesture never races the browser's own
                // touch-scroll handling — we drive Drawer.Body's scroll ourselves instead,
                // until the body hits its scroll-top boundary and this converts into a dismiss.
                if (drag.startedOverBody && bodyRef.current) {
                    bodyRef.current.scrollTop -= incrementalDeltaY;
                }
                drag.lastY = e.clientY;
                drag.lastT = e.timeStamp;
                return;
            }

            drag.dragging = true;
            drag.dragBaseY = deltaY;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            if (sheetRef.current) sheetRef.current.style.transition = 'none';
        }

        e.preventDefault();
        const offset = Math.max(0, deltaY - drag.dragBaseY);
        if (sheetRef.current) sheetRef.current.style.transform = `translateY(${offset}px)`;

        const dt = e.timeStamp - drag.lastT;
        if (dt > 0) drag.velocity = (e.clientY - drag.lastY) / dt;
        drag.lastY = e.clientY;
        drag.lastT = e.timeStamp;
        suppressClickRef.current = true;
    };

    const handleSheetPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current;
        dragRef.current = null;
        if (!drag?.dragging) return;

        const offset = Math.max(0, e.clientY - drag.startY - drag.dragBaseY);
        const shouldClose =
            offset > drag.sheetHeight * CLOSE_DISTANCE_RATIO || drag.velocity > CLOSE_VELOCITY_PX_MS;

        const node = sheetRef.current;

        if (shouldClose) {
            // Hand off to Drawer.Content's own closing animation instead of
            // animating this wrapper too — clear our drag transform now so
            // Ark's exit animation starts from a clean baseline, not fighting
            // a second transform layered underneath it.
            if (node) {
                node.style.transition = '';
                node.style.transform = '';
            }
            onOpenChange(false);
            return;
        }

        if (!node) return;
        node.style.transition = SNAP_TRANSITION;
        node.style.transform = 'translateY(0px)';
        const handleTransitionEnd = () => {
            node.removeEventListener('transitionend', handleTransitionEnd);
            node.style.transition = '';
            node.style.transform = '';
        };
        node.addEventListener('transitionend', handleTransitionEnd);
    };

    const handleSheetClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
        if (suppressClickRef.current) {
            suppressClickRef.current = false;
            e.preventDefault();
            e.stopPropagation();
        }
    };

    const handleSheetPointerCancel = () => {
        const drag = dragRef.current;
        dragRef.current = null;
        const node = sheetRef.current;
        if (!drag?.dragging || !node) return;

        node.style.transition = SNAP_TRANSITION;
        node.style.transform = 'translateY(0px)';
        const handleTransitionEnd = () => {
            node.removeEventListener('transitionend', handleTransitionEnd);
            node.style.transition = '';
            node.style.transform = '';
        };
        node.addEventListener('transitionend', handleTransitionEnd);
    };

    const selectedCultivar = useMemo(
        () => cultivars.find((c) => c.id === selectedCultivarId),
        [cultivars, selectedCultivarId]
    );

    const handleExportImage = async () => {
        if (!specsRef.current || !details) return;

        const cultivarName = selectedCultivar?.name ?? t('pdf.cultivarFilenameFallback');

        try {
            setIsExporting(true);

            const { domToCanvas } = await import('modern-screenshot');
            const scale = 3;
            const isDark = colorMode === 'dark';
            // Mirror theme.ts semantic tokens (surface/text/muted) so the export
            // matches whichever mode the app is currently in.
            const bgColor = isDark ? '#27272a' : '#ffffff';
            const titleColor = isDark ? '#f4f4f5' : '#27272a';
            const subtitleColor = isDark ? '#a1a1aa' : '#71717a';

            const specsCanvas = await domToCanvas(specsRef.current, { backgroundColor: bgColor, scale });

            // The title lives in Drawer.Header, a separate DOM subtree from the
            // specs (Drawer.Body), so it's drawn directly instead of captured.
            const padding = 24 * scale
            const titleFontSize = 22 * scale
            const subtitleFontSize = 13 * scale
            const titleBlockHeight = titleFontSize + subtitleFontSize + 14 * scale
            const width = Math.max(specsCanvas.width, 400 * scale) + padding * 2
            const height = padding + titleBlockHeight + padding + specsCanvas.height + padding

            const canvas = document.createElement('canvas')
            canvas.width = width
            canvas.height = height
            const ctx = canvas.getContext('2d')
            if (!ctx) throw new Error('Canvas 2D context unavailable')

            ctx.fillStyle = bgColor
            ctx.fillRect(0, 0, width, height)

            const fontFamily = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
            ctx.textBaseline = 'top'
            ctx.fillStyle = titleColor
            ctx.font = `700 ${titleFontSize}px ${fontFamily}`
            ctx.fillText(cultivarName, padding, padding)

            ctx.fillStyle = subtitleColor
            ctx.font = `500 ${subtitleFontSize}px ${fontFamily}`
            ctx.fillText(t('cultivars.detailsSubtitle'), padding, padding + titleFontSize + 6 * scale)

            ctx.drawImage(specsCanvas, padding, padding + titleBlockHeight + padding)

            const blob: Blob = await new Promise((resolve, reject) => {
                canvas.toBlob((b) => b ? resolve(b) : reject(new Error('Canvas toBlob failed')), 'image/png')
            })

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
                        mt="max(env(safe-area-inset-top), 16px)"
                        h="calc(100dvh - max(env(safe-area-inset-top), 16px))"
                        pb="env(safe-area-inset-bottom)"
                        pl="env(safe-area-inset-left)"
                        pr="env(safe-area-inset-right)"
                        borderTopRadius="4xl"
                        overflow="hidden"
                    >
                        <Box
                            ref={sheetRef}
                            data-testid="cultivar-details-sheet"
                            // Drawer.Content is display:flex/flexDirection:column and relies on
                            // that to bound Drawer.Body's height (flex:1) so it can scroll
                            // internally — this wrapper must stay a transparent participant in
                            // that flex chain, not a plain block box, or Body's scroll breaks.
                            display="flex"
                            flexDirection="column"
                            flex="1"
                            minHeight={0}
                            // Real touch input can hand a downward drag to the browser's own
                            // scroll/overscroll handling before our JS gets a chance to
                            // preventDefault() — disabling native touch panning here and
                            // driving Drawer.Body's scrollTop ourselves (see
                            // handleSheetPointerMove) avoids that race entirely.
                            touchAction="none"
                            onPointerDown={handleSheetPointerDown}
                            onPointerMove={handleSheetPointerMove}
                            onPointerUp={handleSheetPointerUp}
                            onPointerCancel={handleSheetPointerCancel}
                            onClickCapture={handleSheetClickCapture}
                        >
                        <HStack justify="center" py={2} bg="surface" aria-hidden>
                            <Box w="36px" h="4px" borderRadius="full" bg="border" />
                        </HStack>
                        <Drawer.Header pt={2} pb={5} px={5} borderBottomWidth="1px" borderColor="border" bg="surface">
                            <HStack justify="space-between" w="full">
                                <VStack align="start" gap={0.5}>
                                    <Drawer.Title>
                                        <Text fontSize="xl" fontWeight="700" color="text" letterSpacing="-0.02em">
                                            {selectedCultivar?.name ?? '—'}
                                        </Text>
                                    </Drawer.Title>
                                    <Text fontSize="sm" color="muted" fontWeight="500">
                                        {t('cultivars.detailsSubtitle')}
                                    </Text>
                                </VStack>
                                <HStack gap={1}>
                                    <IconButton
                                        aria-label={t('cultivars.exportImageAriaLabel')}
                                        size="md"
                                        variant="ghost"
                                        borderRadius="full"
                                        color={{ _light: "pasture.700", _dark: "pasture.400" }}
                                        _hover={{ bg: 'border' }}
                                        loading={isExporting}
                                        disabled={!details || isExporting}
                                        onClick={handleExportImage}
                                    >
                                        <LuImageDown />
                                    </IconButton>
                                </HStack>
                            </HStack>
                        </Drawer.Header>

                        <Drawer.Body ref={bodyRef} data-testid="cultivar-details-body" p={0} bg="surface" overflowY="auto" overscrollBehavior="contain">
                            {isLoading ? (
                                <HStack justify="center" align="center" h="200px">
                                    <Spinner size="md" color="muted" />
                                </HStack>
                            ) : !details ? (
                                <HStack justify="center" align="center" h="200px">
                                    <Text fontSize="sm" color="muted">{t('cultivars.noDetails')}</Text>
                                </HStack>
                            ) : (
                                <Stack ref={specsRef} gap={0} maxW="1200px" mx="auto">
                                    <Box p={6}>
                                        <SectionHeader>{t('cultivars.performanceIndicators')}</SectionHeader>
                                        <Stack gap={5}>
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
                                                <DetailRow label={t('cultivars.growthForm')} value={details.growth_form} />
                                                <DetailRow label={t('cultivars.usage')} value={details.usage} />
                                                <DetailRow label={t('cultivars.growthCycle')} value={details.growth_cycle} />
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
                                            <HStack gap={1.5} opacity={0.5}>
                                                <Text fontSize="xs" color="muted">{t('cultivars.source')}</Text>
                                                <Text fontSize="xs" color="muted" fontWeight="600">EMBRAPA</Text>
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
                            px={5}
                            py={3}
                            pb="calc(env(safe-area-inset-bottom) + 0.75rem)"
                            borderTopWidth="1px"
                            borderColor="border"
                            bg="surface"
                        >
                            <Button
                                onClick={() => onOpenChange(false)}
                                width="full"
                                size="md"
                                color="danger"
                                variant="ghost"
                                fontWeight="600"
                            >
                                {t('common.close')}
                            </Button>
                        </Drawer.Footer>
                        </Box>
                    </Drawer.Content>
                </Drawer.Positioner>
            </Portal>
        </Drawer.Root>
    );
}
