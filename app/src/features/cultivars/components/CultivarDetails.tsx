import React, { memo, useMemo, useEffect, useRef, useState } from 'react';
import {
    Box,
    Button,
    Stack,
    HStack,
    Flex,
    Text,
    Icon,
    IconButton,
    Link,
} from '@chakra-ui/react';
import { useNavigate } from 'react-router-dom';
import { MdImage, MdOpenInNew } from 'react-icons/md';
import { knownUses, useCultivars } from '@/features/cultivars';
import { openInCalculator } from '@/features/calculator/utils/calculatorLoad';
import { useLanguage } from '@/i18n';
import { toaster, useColorMode } from '@/components/ui';
import { BottomSheet, ErrorState, LoadingState } from '@/components/common';
import { shareOrDownloadFile, sanitizeForFilename } from '@/lib/share';
import { buildCultivarSpecsImageBlob } from './exportCultivarSpecsImage';
import { formatRange } from './formatRange';
import {
    RANGES,
    SCALE_LABELS,
    SECTIONS,
    USE_LABELS,
    hasRange,
    scaleStep,
    scaleStepLabel,
    sourceLine,
    sourceLinks,
} from './detailsDisplay';

declare const __APP_NAME__: string

interface CultivarDetailsProps {
    selectedCultivarId: string | null;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
}

// Above md the sheet is a dialog whose header already sits on the capped column; a
// section gutter there would indent the content past the title.
const SECTION_PX = { base: 6, md: 0 };

// One hue on purpose: a high requirement is not "good" the way a high tolerance is, so
// red-to-green would mislead on half the rows.
const ScaleRow = memo(({ label, value }: { label: string; value: number | null | undefined }) => {
    const { t } = useLanguage();
    const step = scaleStep(value) ?? 0;
    return (
        <Box py={3}>
            {/* Wraps so the step drops under a long label at large text sizes. */}
            <HStack justify="space-between" align="baseline" gap={3} mb={2} wrap="wrap">
                <Text textStyle="body" color="text">{label}</Text>
                <Text textStyle="label" color="muted" flexShrink={0}>{scaleStepLabel(value, t) ?? '—'}</Text>
            </HStack>
            <HStack gap={1} aria-hidden="true">
                {[1, 2, 3, 4, 5].map((i) => (
                    <Box
                        key={i}
                        flex="1"
                        h={2}
                        borderRadius="full"
                        // Empty segments are hollow rings in `outline` (3:1 on the card): a
                        // solid `border` track vanished, and with it the "out of five" scale.
                        bg={i <= step ? 'primary' : 'transparent'}
                        border="2px solid"
                        borderColor={i <= step ? 'primary' : 'outline'}
                    />
                ))}
            </HStack>
        </Box>
    );
});

const SectionHeader = memo(({ children }: { children: React.ReactNode }) => (
    <Text textStyle="sectionTitle" color="text" mb={2}>
        {children}
    </Text>
));

const DetailRow = memo(({ label, value }: { label: string; value: string | null | undefined }) => (
    <Box py={3}>
        <Text textStyle="label" color="muted" mb={1}>
            {label}
        </Text>
        <Text textStyle="body" color="text" fontVariantNumeric="tabular-nums">
            {value ?? '—'}
        </Text>
    </Box>
));

// Inline icon glued to the last word: as a flex item it shrank and drifted to the edge on a wrapped label.
const LinkLabel = ({ label }: { label: string }) => {
    const cut = label.lastIndexOf(' ') + 1;
    return (
        <span>
            {label.slice(0, cut)}
            <Box as="span" whiteSpace="nowrap">
                {label.slice(cut)}
                <Icon as={MdOpenInNew} boxSize="1em" ms={1} verticalAlign="-0.125em" aria-hidden="true" />
            </Box>
        </span>
    );
};

export function CultivarDetails({ selectedCultivarId, isOpen, onOpenChange }: CultivarDetailsProps) {
    const { t, locale } = useLanguage();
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

    const uses = details ? knownUses(details) : [];
    const cycleLine = details
        ? [
            details.growth_cycle === 'perene' ? t('cultivars.growthCyclePerennial')
                : details.growth_cycle === 'anual' ? t('cultivars.growthCycleAnnual') : null,
            details.propagation === 'seed' ? t('cultivars.propagationSeed')
                : details.propagation === 'seedlings' ? t('cultivars.propagationSeedlings') : null,
        ].filter(Boolean).join(' · ')
        : '';
    // A row with no value is left out, and a section with none at all: a page of dashes
    // says nothing a seller can use.
    const sections = details
        ? SECTIONS
            .filter((s) => !s.use || uses.includes(s.use))
            .map((s) => ({
                ...s,
                scales: (s.scales ?? []).filter((k) => scaleStep(details[k]) != null),
                ranges: (s.ranges ?? []).filter((k) => hasRange(details, k)),
            }))
            .filter((s) => s.scales.length + s.ranges.length > 0)
        : [];
    const source = details ? sourceLine(details, locale, t) : null;
    const links = details ? sourceLinks(details, t) : [];
    const hasContent = uses.length > 0 || Boolean(cycleLine) || sections.length > 0;
    const isSeedlings = details?.propagation === 'seedlings';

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
                    boxSize={12}
                    variant="ghost"
                    borderRadius="full"
                    color="primary"
                    _hover={{ bg: 'border' }}
                    loading={isExporting}
                    disabled={!details || !hasContent || isExporting}
                    onClick={handleExportImage}
                >
                    <MdImage />
                </IconButton>
            }
            footer={
                isSeedlings ? (
                    <Text textStyle="bodySm" color="muted" textAlign="center" py={2}>
                        {t('cultivars.seedlingsNoCalculator')}
                    </Text>
                ) : (
                    <Button
                        width="full"
                        size="md"
                        minH={12}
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
                )
            }
            // Every section below pads itself; the shell's gutters would double them.
            bodyProps={{ p: 0 }}
            contentMaxW="720px"
        >
            {isLoading ? (
                <Box p={6}>
                    <LoadingState rows={4} />
                </Box>
            ) : error ? (
                <ErrorState message={t('cultivars.loadFailedBody')} />
            ) : !details || !hasContent ? (
                <Flex justify="center" align="center" h="200px">
                    <Text textStyle="body" color="muted">{t('cultivars.noDetails')}</Text>
                </Flex>
            ) : (
                <>
                    <Stack ref={specsRef} gap={0} divideY="1px" divideColor="border">
                        {(uses.length > 0 || cycleLine) && (
                            <Stack px={SECTION_PX} py={4} gap={3}>
                                {uses.length > 0 && (
                                    <Flex as="ul" aria-label={t('cultivars.usesLabel')} wrap="wrap" gap={2} listStyleType="none">
                                        {uses.map((use) => (
                                            <Box
                                                as="li"
                                                key={use}
                                                px={3}
                                                py={1}
                                                borderRadius="control"
                                                bg="secondaryContainer"
                                                color="onSecondaryContainer"
                                                textStyle="label"
                                            >
                                                {t(USE_LABELS[use])}
                                            </Box>
                                        ))}
                                    </Flex>
                                )}
                                {cycleLine && <Text textStyle="body" color="muted">{cycleLine}</Text>}
                            </Stack>
                        )}

                        {sections.map((section) => (
                            <Box as="section" key={section.id} aria-label={t(section.title)} px={SECTION_PX} py={4}>
                                <SectionHeader>{t(section.title)}</SectionHeader>
                                <Stack gap={0} divideY="1px" divideColor="border">
                                    {section.scales.map((key) => (
                                        <ScaleRow key={key} label={t(SCALE_LABELS[key])} value={details[key]} />
                                    ))}
                                    {section.ranges.map((key) => (
                                        <DetailRow
                                            key={key}
                                            label={t(RANGES[key].label)}
                                            value={formatRange(details[key], t(RANGES[key].unit), locale, t)}
                                        />
                                    ))}
                                </Stack>
                                {section.id === 'cattle' && section.ranges.some((k) => k !== 'dm_yield_t_ha_year') && (
                                    <Text textStyle="bodySm" color="muted" mt={2}>{t('cultivars.seasonalNote')}</Text>
                                )}
                            </Box>
                        ))}

                        {source && (
                            <Box px={SECTION_PX} py={3}>
                                <Text textStyle="bodySm" color="muted">{source}</Text>
                            </Box>
                        )}
                    </Stack>
                    {/* Outside the export: a link is dead in a PNG. */}
                    {links.length > 0 && (
                        <Stack px={SECTION_PX} pb={4} gap={1} align="flex-start">
                            {links.map((link) => (
                                <Link
                                    key={link.url}
                                    href={link.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    color="primary"
                                    textStyle="label"
                                    display="flex"
                                    alignItems="center"
                                    minH={12}
                                >
                                    <LinkLabel label={link.label} />
                                </Link>
                            ))}
                        </Stack>
                    )}
                </>
            )}
        </BottomSheet>
    );
}
