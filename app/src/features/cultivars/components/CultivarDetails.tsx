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
import { SIDE_PANE_MAX_HEIGHT, SIDE_PANE_TOP } from '@/constants/layout';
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

interface CultivarDetailsPaneProps {
    selectedCultivarId: string | null;
}

// Acima de md a sheet é um dialog cujo header já fica na coluna limitada; um gutter
// de seção ali recuaria o conteúdo além do título.
const SHEET_SECTION_PX = { base: 6, md: 0 };

// Uma só cor de propósito: uma exigência alta não é "boa" como uma tolerância alta,
// então vermelho-a-verde enganaria em metade das linhas.
const ScaleRow = memo(({ label, value }: { label: string; value: number | null | undefined }) => {
    const { t } = useLanguage();
    const step = scaleStep(value) ?? 0;
    return (
        <Box py={3}>
            {/* Quebra para o passo descer sob um rótulo longo em tamanhos de texto grandes. */}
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
                        // Segmentos vazios são anéis em `outline` (3:1 sobre o card): uma trilha sólida
                        // em `border` sumia, e com ela a escala "de cinco".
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

// Ícone inline colado à última palavra: como item flex, encolhia e fugia para a borda num rótulo quebrado.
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

// Sheet no celular, painel ao lado da lista no desktop: as mesmas partes em duas molduras.
function useDetailsParts(selectedCultivarId: string | null, sectionPx: typeof SHEET_SECTION_PX | number) {
    const { t, locale } = useLanguage();
    const { colorMode } = useColorMode();
    const navigate = useNavigate();
    const { cultivars, cultivarId, details, isLoading, error, setCultivarId } = useCultivars();
    const [isExporting, setIsExporting] = useState(false);
    const specsRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        setCultivarId(selectedCultivarId);
    }, [selectedCultivarId, setCultivarId]);
    // Entre a troca e o efeito acima, o contexto ainda descreve a cultivar anterior.
    const isPending = isLoading || cultivarId !== selectedCultivarId;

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
    // Linha sem valor fica de fora, e seção sem nenhum também: uma página de traços
    // não diz nada que o vendedor possa usar.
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
            // Uma sheet de compartilhamento dispensada não entregou nada, então não há o que confirmar.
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

    const title = selectedCultivar?.name ?? '—';

    const actions = (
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
    );

    const footer = isSeedlings ? (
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
    );

    const body = isPending ? (
        // Do cache o detalhe chega em ~70ms: sem o atraso, o esqueleto piscava a cada troca.
        <Box p={6} animationName="fade-in" animationDuration="fast" animationDelay="200ms" animationFillMode="both">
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
                    <Stack px={sectionPx} py={4} gap={3}>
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
                    <Box as="section" key={section.id} aria-label={t(section.title)} px={sectionPx} py={4}>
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
                    <Box px={sectionPx} py={3}>
                        <Text textStyle="bodySm" color="muted">{source}</Text>
                    </Box>
                )}
            </Stack>
            {/* Fora da exportação: um link não funciona num PNG. */}
            {links.length > 0 && (
                <Stack px={sectionPx} pb={4} gap={1} align="flex-start">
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
    );

    return { title, subtitle: t('cultivars.detailsSubtitle'), actions, footer, body };
}

export function CultivarDetails({ selectedCultivarId, isOpen, onOpenChange }: CultivarDetailsProps) {
    const { title, subtitle, actions, footer, body } = useDetailsParts(selectedCultivarId, SHEET_SECTION_PX);

    return (
        <BottomSheet
            open={isOpen}
            onOpenChange={onOpenChange}
            title={title}
            subtitle={subtitle}
            actions={actions}
            footer={footer}
            // Cada seção tem padding próprio; os gutters do shell o dobrariam.
            bodyProps={{ p: 0 }}
            contentMaxW="720px"
        >
            {body}
        </BottomSheet>
    );
}

export function CultivarDetailsPane({ selectedCultivarId }: CultivarDetailsPaneProps) {
    const { title, subtitle, actions, footer, body } = useDetailsParts(selectedCultivarId, 6);

    return (
        <Flex
            as="section"
            aria-label={title}
            direction="column"
            position="sticky"
            top={SIDE_PANE_TOP}
            // Altura fixa, não máxima: encolhendo a cada carregamento, o rodapé pularia a cada clique.
            h={SIDE_PANE_MAX_HEIGHT}
            bg="surface"
            border="1px solid"
            borderColor="border"
            borderRadius="surface"
            overflow="hidden"
        >
            <HStack justify="space-between" gap={3} px={6} py={3} borderBottom="1px solid" borderColor="border">
                <Box minW={0}>
                    <Text as="h2" textStyle="pageTitle" color="text" translate="no">{title}</Text>
                    <Text textStyle="bodySm" color="muted">{subtitle}</Text>
                </Box>
                {actions}
            </HStack>
            {/* A key volta ao topo: a cultivar nova abria na altura em que a anterior parou. */}
            <Box key={selectedCultivarId} flex="1" minH={0} overflowY="auto">{body}</Box>
            <Box px={6} py={4} borderTop="1px solid" borderColor="border">{footer}</Box>
        </Flex>
    );
}
