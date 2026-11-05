import { CloseButton, Dialog, Flex, Image, SimpleGrid, Stack, Text, Portal } from "@chakra-ui/react";
import { type LogoPlate } from "@/utils/logoPlate";
import { useImageURL } from "@/features/images";
import { useLanguage } from "@/i18n";
import { LogoInkReadout, LogoPlateField, LogoPreviewFrame } from "./logoArtwork";
import { useLogoFacts } from "./logoInk";

interface Props {
    open: boolean;
    name: string;
    imageId: string | undefined;
    plate: LogoPlate;
    onClose: () => void;
    /** Omitido onde a placa aparece mas não é editável. */
    onPlateChange?: (plate: LogoPlate) => void;
}

// Mantido à mão igual a WATERMARK_OPACITY em app/src/lib/pdf/chrome.ts: uma prévia que mente
// sobre o relatório é pior que nenhuma.
const WATERMARK_OPACITY = 0.09;
const WATERMARK_PERCENT = Math.round(WATERMARK_OPACITY * 100);

export function LogoPreviewDialog({ open, name, imageId, plate, onClose, onPlateChange }: Props) {
    const { t } = useLanguage();
    const { url, isLoading } = useImageURL(open ? imageId : undefined);
    const facts = useLogoFacts(open ? url : null);

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Portal>
                <Dialog.Positioner>
                    <Dialog.Backdrop />
                    {/* Largo o bastante para dois painéis no desktop: é uma comparação, e numa
                         coluna só os números ficavam a uma rolagem da arte. */}
                    <Dialog.Content borderRadius="surface" p={2} maxW={{ base: "calc(100vw - 2rem)", sm: "lg", md: "3xl" }} w="full">
                        <Dialog.Header>
                            <Dialog.Title>{name}</Dialog.Title>
                        </Dialog.Header>

                        <Dialog.Body pt={4} maxH="70vh" overflowY="auto">
                            <SimpleGrid columns={{ base: 1, md: 2 }} gap={{ base: 4, md: 6 }} alignItems="start">
                                <LogoPlateField
                                    name={name}
                                    url={url}
                                    plate={plate}
                                    isLoading={isLoading}
                                    onPlateChange={onPlateChange}
                                />

                                <Stack gap={4}>
                                    {url && (
                                        <LogoPreviewFrame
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
                                        </LogoPreviewFrame>
                                    )}

                                    <LogoInkReadout ink={facts?.ink} />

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
            </Portal>
        </Dialog.Root>
    );
}
