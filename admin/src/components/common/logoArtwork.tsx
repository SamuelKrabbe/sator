import { type ReactNode } from "react";
import { Box, Flex, HStack, Image, RadioGroup, Skeleton, Stack, Text } from "@chakra-ui/react";
import { MdHideImage, MdWarningAmber } from "react-icons/md";
import { logoPlateBg, PLATE_SWATCHES, type InkAnalysis, type LogoPlate } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";
import { usePlateLabels } from "./logoInk";

declare const __APP_NAME__: string;
declare const __CLIENT_APP_NAME__: string;

/** Cada prévia diz onde fica, ou o leitor precisa adivinhar por que o mesmo logo aparece duas vezes. */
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
    /** Omitido onde a placa aparece mas não é editável. */
    onPlateChange?: (plate: LogoPlate) => void;
    /** Onde esta arte aparece, para um logo que não é de marca. */
    where?: { label: string; hint?: string };
}

/** A arte num tamanho que permite decidir a placa, sobre o seletor que a muda. Compartilhado
    para o painel de revisão e o formulário de upload não divergirem. */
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

            {/* O seletor fica sob a prévia que ele repinta, para o celular
                 não rolar além de uma segunda prévia até chegar nele. */}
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
                        // Sem o ponto do radio, que parecia uma segunda amostra ao lado do chip. O anel fica no
                        // item: o input oculto recebe o foco e não mostra nada.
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
                                        // outline, não border: o chip claro é branco num diálogo branco, e
                                        // um hairline decorativo o deixava invisível.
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

/** Ausente sempre que os pixels não puderam ser lidos (canvas contaminado no navegador, sem
    contexto 2d no jsdom), então todo chamador degrada só para as prévias. */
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
            {/* Substitui uma prévia quadriculada: a placa escura já
                 mostra a caixa, e isto diz por que ela está ali. */}
            {!ink.hasTransparency && (
                <Text textStyle="bodySm" color="muted">
                    {t('logoPreview.opaqueFile')}
                </Text>
            )}
        </Stack>
    );
}
