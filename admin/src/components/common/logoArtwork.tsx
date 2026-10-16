import { type ReactNode } from "react";
import { Box, Flex, HStack, Image, RadioGroup, Skeleton, Stack, Text } from "@chakra-ui/react";
import { MdHideImage, MdWarningAmber } from "react-icons/md";
import { logoPlateBg, PLATE_SWATCHES, type InkAnalysis, type LogoPlate } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";
import { usePlateLabels } from "./logoInk";

declare const __APP_NAME__: string;
declare const __CLIENT_APP_NAME__: string;

// Each preview says where it is, or a reader has to guess why the same logo is
// shown twice.
export function LogoPreviewFrame({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
    return (
        <Stack gap={1}>
            <Text textStyle="label" color="text">{label}</Text>
            {hint && <Text textStyle="bodySm" color="muted">{hint}</Text>}
            {children}
        </Stack>
    );
}

interface PlateFieldProps {
    name: string;
    url: string | null;
    plate: LogoPlate;
    isLoading?: boolean;
    /** Omitted where the plate is shown but not editable. */
    onPlateChange?: (plate: LogoPlate) => void;
    /** Where this artwork appears, for a logo that is not a brand's. */
    where?: { label: string; hint?: string };
}

// The artwork at a size a plate decision can be made from, over the picker that
// changes it. Shared so the review panel and the upload form cannot drift.
export function LogoPlateField({ name, url, plate, isLoading, onPlateChange, where }: PlateFieldProps) {
    const { t } = useLanguage();
    const plateLabels = usePlateLabels();

    return (
        <Stack gap={4}>
            <LogoPreviewFrame
                label={where?.label ?? t('logoPreview.whereApp', { clientApp: __CLIENT_APP_NAME__, adminApp: __APP_NAME__ })}
                hint={where ? where.hint : t('logoPreview.whereAppHint')}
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
            </LogoPreviewFrame>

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
                        // The ring rides on the item: the hidden input takes focus, and with no
                        // control drawn nothing else would show where it is.
                        <RadioGroup.Item
                            key={value}
                            value={value}
                            cursor="pointer"
                            borderRadius="control"
                            _focusVisible={{ outline: "2px solid", outlineColor: "primary", outlineOffset: "2px" }}
                        >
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
    );
}

// Absent whenever the pixels could not be read — a tainted canvas in the browser,
// no 2d context in jsdom — so every caller degrades to the previews alone.
export function LogoInkReadout({ ink }: { ink: InkAnalysis | null | undefined }) {
    const { t } = useLanguage();
    const plateLabels = usePlateLabels();

    if (!ink || ink.inkPixels === 0) return null;

    return (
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
                    ? t('logoPreview.recommendation', { plate: plateLabels[ink.recommendedPlate] })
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
    );
}
