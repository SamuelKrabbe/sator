import { useEffect, useState, type ReactNode } from "react";
import {
    Box,
    CloseButton,
    Dialog,
    Flex,
    HStack,
    Image,
    RadioGroup,
    SimpleGrid,
    Skeleton,
    Stack,
    Text,
} from "@chakra-ui/react";
import { MdHideImage, MdWarningAmber } from "react-icons/md";
import { useImageURL } from "@/features/images";
import {
    analyseInk,
    logoPlateBg,
    PLATE_SWATCHES,
    type InkAnalysis,
    type LogoPlate,
} from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";

declare const __APP_NAME__: string;
declare const __CLIENT_APP_NAME__: string;

interface Props {
    open: boolean;
    name: string;
    imageId: string | undefined;
    plate: LogoPlate;
    onClose: () => void;
    /** Omitted where the plate is shown but not editable. */
    onPlateChange?: (plate: LogoPlate) => void;
}

interface LogoFacts {
    width: number;
    height: number;
    ink: InkAnalysis | null;
}

// Loaded through a second Image rather than the one on screen: the sample needs
// crossOrigin, and a bucket that does not answer with CORS headers would then
// leave the reader with no logo at all instead of no numbers.
function useLogoFacts(url: string | null): LogoFacts | null {
    // The measured URL is stored with its result so a switch to another logo
    // reads as "not measured yet" without a synchronous reset in the effect.
    const [measured, setMeasured] = useState<{ url: string; facts: LogoFacts } | null>(null);

    useEffect(() => {
        if (!url) return;

        let isMounted = true;
        const probe = new window.Image();
        probe.crossOrigin = "anonymous";

        probe.onload = () => {
            if (!isMounted) return;
            setMeasured({
                url,
                facts: { width: probe.naturalWidth, height: probe.naturalHeight, ink: measureInk(probe) },
            });
        };
        probe.onerror = () => {
            // A blocked origin costs the numbers, never the preview above them.
            console.warn("[LogoPreviewDialog] Could not load the logo for measurement");
        };
        probe.src = url;

        return () => { isMounted = false; };
    }, [url]);

    return measured && measured.url === url ? measured.facts : null;
}

function measureInk(img: HTMLImageElement): InkAnalysis | null {
    try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        ctx.drawImage(img, 0, 0);
        return analyseInk(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
    } catch (err) {
        // A canvas tainted by a logo the bucket served without CORS headers throws
        // on read; jsdom has no 2d context at all.
        console.warn("[LogoPreviewDialog] Could not measure the logo's ink", err);
        return null;
    }
}

// Kept in step by hand with WATERMARK_OPACITY in app/src/lib/pdf/chrome.ts —
// there is no shared package, and a preview that lies about the report is worse
// than none.
const WATERMARK_OPACITY = 0.09;
const WATERMARK_PERCENT = Math.round(WATERMARK_OPACITY * 100);

// Each preview says where it is, or a reader has to guess why the same logo is
// shown twice.
function Preview({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
    return (
        <Stack gap={1}>
            <Text textStyle="label" color="text">{label}</Text>
            {hint && <Text textStyle="bodySm" color="muted">{hint}</Text>}
            {children}
        </Stack>
    );
}

export function LogoPreviewDialog({ open, name, imageId, plate, onClose, onPlateChange }: Props) {
    const { t } = useLanguage();
    const { url, isLoading } = useImageURL(open ? imageId : undefined);
    const facts = useLogoFacts(open ? url : null);
    const ink = facts?.ink;

    const plateLabels: Record<LogoPlate, string> = {
        light: t('logoPreview.plateLight'),
        dark: t('logoPreview.plateDark'),
    };

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Dialog.Positioner>
                <Dialog.Backdrop />
                {/* Wide enough for two panes on a desktop: this is a comparison, and
                    stacked in one column the numbers sat a scroll away from the art. */}
                <Dialog.Content borderRadius="surface" p={2} maxW={{ base: "calc(100vw - 2rem)", sm: "lg", md: "3xl" }} w="full">
                    <Dialog.Header>
                        <Dialog.Title>{name}</Dialog.Title>
                    </Dialog.Header>

                    <Dialog.Body pt={4} maxH="70vh" overflowY="auto">
                        <SimpleGrid columns={{ base: 1, md: 2 }} gap={{ base: 4, md: 6 }} alignItems="start">
                        <Stack gap={4}>
                            <Preview
                                label={t('logoPreview.whereApp', {
                                    clientApp: __CLIENT_APP_NAME__,
                                    adminApp: __APP_NAME__,
                                })}
                                hint={t('logoPreview.whereAppHint')}
                            >
                                <Flex
                                    data-testid="logo-preview-plate"
                                    align="center"
                                    justify="center"
                                    bg={logoPlateBg(plate)}
                                    border="1px solid"
                                    borderColor="border"
                                    borderRadius="control"
                                    minH="180px"
                                    p={6}
                                >
                                    {isLoading ? (
                                        <Skeleton h="120px" w="200px" borderRadius="control" />
                                    ) : url ? (
                                        <Image src={url} alt={name} maxH="160px" maxW="full" objectFit="contain" />
                                    ) : (
                                        <HStack gap={2} color="muted">
                                            <MdHideImage />
                                            <Text textStyle="body">{t('logoPreview.noLogo')}</Text>
                                        </HStack>
                                    )}
                                </Flex>
                            </Preview>

                            {/* The picker stays under the preview it repaints, so a phone
                                does not scroll past a second preview to reach it. */}
                            <RadioGroup.Root
                                value={plate}
                                onValueChange={(e) => onPlateChange?.(e.value as LogoPlate)}
                                disabled={!onPlateChange}
                            >
                                <Text textStyle="label" color="text" mb={2}>
                                    {t('logoPreview.plateLabel')}
                                </Text>
                                <HStack gap={3}>
                                    {PLATE_SWATCHES.map(({ plate: value, hex }) => (
                                        // No radio dot: beside a colour chip it read as a second
                                        // swatch. The chip is the control, and the ring is its state.
                                        <RadioGroup.Item key={value} value={value} cursor="pointer">
                                            <RadioGroup.ItemHiddenInput />
                                            <RadioGroup.ItemText>
                                                <HStack
                                                    gap={2}
                                                    px={2}
                                                    py={1}
                                                    borderRadius="control"
                                                    borderWidth="2px"
                                                    borderColor={value === plate ? "primary" : "transparent"}
                                                    bg={value === plate ? "primaryContainer" : "transparent"}
                                                >
                                                    <Box
                                                        w="6"
                                                        h="4"
                                                        borderRadius="control"
                                                        border="1px solid"
                                                        // outline, not border: the light chip is white on a white
                                                        // dialog, and a decorative hairline left it invisible.
                                                        borderColor="outline"
                                                        style={{ backgroundColor: hex }}
                                                    />
                                                    <Text textStyle="body" color={value === plate ? "onPrimaryContainer" : "text"}>
                                                        {plateLabels[value]}
                                                    </Text>
                                                </HStack>
                                            </RadioGroup.ItemText>
                                        </RadioGroup.Item>
                                    ))}
                                </HStack>
                            </RadioGroup.Root>
                        </Stack>

                        <Stack gap={4}>
                            {url && (
                                <Preview
                                    label={t('logoPreview.wherePdf')}
                                    hint={t('logoPreview.wherePdfHint', { percent: WATERMARK_PERCENT })}
                                >
                                    <Flex
                                        align="center"
                                        justify="center"
                                        borderRadius="control"
                                        border="1px solid"
                                        borderColor="border"
                                        bg="#FFFFFF"
                                        h="96px"
                                        p={3}
                                    >
                                        <Image
                                            src={url}
                                            alt=""
                                            opacity={WATERMARK_OPACITY}
                                            maxH="full"
                                            maxW="full"
                                            objectFit="contain"
                                        />
                                    </Flex>
                                </Preview>
                            )}

                            {ink && ink.inkPixels > 0 && (
                                <Stack data-testid="logo-ink-measurement" gap={1}>
                                    {PLATE_SWATCHES.map(({ plate: value }) => (
                                        <Text key={value} textStyle="bodySm" color="muted">
                                            {t('logoPreview.contrastRow', {
                                                plate: plateLabels[value],
                                                ratio: ink.contrast[value].toFixed(2),
                                            })}
                                        </Text>
                                    ))}
                                    <Text textStyle="bodySm" color={ink.passesAA ? "muted" : "onWarningContainer"}>
                                        {ink.passesAA
                                            ? t('logoPreview.recommendation', {
                                                plate: plateLabels[ink.recommendedPlate],
                                            })
                                            : t('logoPreview.noPlatePasses')}
                                    </Text>
                                    {!ink.passesAA && (
                                        <HStack gap={1} color="onWarningContainer">
                                            <MdWarningAmber />
                                            <Text textStyle="bodySm">{t('logoPreview.assetHint')}</Text>
                                        </HStack>
                                    )}
                                    {/* Replaces a checkerboard preview: the dark plate already
                                        shows the box, and this says why it is there. */}
                                    {!ink.hasTransparency && (
                                        <Text textStyle="bodySm" color="muted">
                                            {t('logoPreview.opaqueFile')}
                                        </Text>
                                    )}
                                </Stack>
                            )}

                            {facts && (
                                <Text textStyle="bodySm" color="muted" fontFamily="mono">
                                    {t('logoPreview.dimensions', { width: facts.width, height: facts.height })}
                                </Text>
                            )}
                        </Stack>
                        </SimpleGrid>
                    </Dialog.Body>

                    <Dialog.CloseTrigger asChild>
                        <CloseButton size="sm" variant="ghost" aria-label={t('common.close')} />
                    </Dialog.CloseTrigger>
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root>
    );
}
