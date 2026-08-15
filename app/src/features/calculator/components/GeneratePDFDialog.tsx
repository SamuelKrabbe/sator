import {
    Box,
    Button,
    CloseButton,
    Dialog,
    Input,
    Stack,
    Field,
    Portal,
    Text,
} from '@chakra-ui/react';
import { useRef, useState } from 'react';
import { MdInfoOutline, MdDescription, MdBadge } from "react-icons/md";
import { ToggleTip, toaster } from '@/components/ui';
import { useCultivars } from '@/features/cultivars';
import type { StandardWithPms } from '@/features/standards';
import { useLanguage } from '@/i18n';
import { brsErrorMessageKey, usePdfWatermark } from '../hooks/usePdfWatermark';
import {
    type AreaResult,
    type FormState,
    type Result,
    isFormValid
} from "@/features/calculator";
import { PdfPreviewDialog } from './PdfPreviewDialog';
import type { BuiltPdf } from '@/lib/pdf';
import { downloadFile } from '@/lib/share';

interface ClientPdfDialogProps {
    spvResult: Result | null;
    spvFormState: FormState | null;
    spvAreaResult?: AreaResult | null;
    standards: StandardWithPms[];
    disabled?: boolean;
    /** Called only after the PDF actually reaches the user (share or download succeeded). */
    onPdfDelivered?: () => void;
}

export interface ClientData {
    clientName: string;
    farmName: string;
}

const emptyClientData: ClientData = {
    clientName: '',
    farmName: ''
};

export function GeneratePdfDialog({
    spvResult,
    spvFormState,
    spvAreaResult = null,
    standards,
    disabled = false,
    onPdfDelivered,
}: ClientPdfDialogProps) {
    const { t, language } = useLanguage();
    const { cultivars } = useCultivars();

    const [isOpen, setIsOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [isSharing, setIsSharing] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const [clientData, setClientData] = useState<ClientData>(emptyClientData);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const builtPdfRef = useRef<BuiltPdf | null>(null);

    const selectedCultivar = cultivars.find(c => c.name === spvFormState?.cultivarName);
    const isBrs = selectedCultivar?.is_brs ?? false;
    const { brsBrand, brsWatermarkData, brsError, isBrsLoading, brsUnavailable, resolveForGeneration } =
        usePdfWatermark(isBrs);

    const handleInputChange = (field: keyof ClientData) => (
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        setClientData(prev => ({
            ...prev,
            [field]: e.target.value
        }));
    };

    const closePreview = () => {
        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
        }
        setPreviewUrl(null);
        builtPdfRef.current = null;
    };

    const resetForm = () => {
        closePreview();
        setClientData(emptyClientData);
        setIsOpen(false);
    };

    const handleGenerate = async () => {
        if (!spvResult || !spvFormState) {
            toaster.create({
                title: t('calculator.calculateBeforePdfToast'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            return;
        }

        if (!isFormValid(spvFormState, selectedCultivar, standards)) {
            toaster.create({
                title: t('calculator.fillAllFieldsPdfToast'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            return;
        }

        if (isBrs && !brsWatermarkData) {
            toaster.create({
                title: t(brsErrorMessageKey(brsError)),
                type: "error",
                duration: 4000,
                closable: true,
            });
            return;
        }

        try {
            setIsLoading(true);

            const { buildPdfDocument } = await import("@/lib/pdf");
            const { watermarkData, watermarkFallbacks } = await resolveForGeneration();

            const built = await buildPdfDocument(
                spvResult,
                spvFormState,
                clientData,
                watermarkData,
                watermarkFallbacks,
                language,
                standards,
                spvAreaResult ?? undefined,
            );

            if (!built) {
                if (isBrs) {
                    toaster.create({
                        title: t('calculator.brsUnavailable'),
                        type: "error",
                        duration: 4000,
                        closable: true,
                    });
                }
                return;
            }

            builtPdfRef.current = built;
            setPreviewUrl(URL.createObjectURL(built.doc.output('blob')));
            setIsOpen(false);
        } catch (error) {
            toaster.create({
                title: t('calculator.pdfErrorToast'),
                description: t('common.tryAgain'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            console.error(error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleShare = async () => {
        if (!builtPdfRef.current) {
            return;
        }

        try {
            setIsSharing(true);

            const { shareOrDownloadPdf } = await import("@/lib/pdf");
            await shareOrDownloadPdf(builtPdfRef.current);

            toaster.create({
                title: t('calculator.pdfSuccessToast'),
                type: "success",
                duration: 3000,
                closable: true,
            });

            resetForm();
            onPdfDelivered?.();
        } catch (error) {
            toaster.create({
                title: t('calculator.pdfErrorToast'),
                description: t('common.tryAgain'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            console.error(error);
        } finally {
            setIsSharing(false);
        }
    };

    const handleDownload = async () => {
        if (!builtPdfRef.current) {
            return;
        }

        try {
            setIsDownloading(true);

            const { doc, filename } = builtPdfRef.current;
            downloadFile(doc.output('blob'), filename);

            toaster.create({
                title: t('calculator.pdfSuccessToast'),
                type: "success",
                duration: 3000,
                closable: true,
            });

            resetForm();
            onPdfDelivered?.();
        } catch (error) {
            toaster.create({
                title: t('calculator.pdfErrorToast'),
                description: t('common.tryAgain'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            console.error(error);
        } finally {
            setIsDownloading(false);
        }
    };

    return (
        <>
            <Button
                size="md"
                width="full"
                bg={{ _light: "pasture.600", _dark: "pasture.400" }}
                color={{ _light: "white", _dark: "gray.900" }}
                fontWeight="semibold"
                borderRadius="control"
                _hover={{ bg: { _light: "pasture.700", _dark: "pasture.300" } }}
                _active={{ bg: { _light: "pasture.800", _dark: "pasture.500" } }}
                disabled={disabled}
                onClick={() => setIsOpen(true)}
            >
                <MdDescription />
                {t('calculator.generateReport')}
            </Button>

            <Dialog.Root
                scrollBehavior="inside"
                open={isOpen}
                onOpenChange={(e) => !isLoading && setIsOpen(e.open)}
            >
                <Portal>
                    <Dialog.Backdrop />
                    <Dialog.Positioner>
                        <Dialog.Content
                          maxH="85dvh"
                          my="auto"
                          overflowY="auto"
                        >
                            <Dialog.Header display="flex" alignItems="center" gap={2}>
                                <MdBadge />
                                <Text fontWeight="semibold">
                                    {t('calculator.clientDataTitle')}
                                </Text>

                                <ToggleTip
                                    content={t('calculator.clientDataTooltip')}
                                    contentProps={{
                                        maxW: "250px",
                                        textAlign: "center"
                                    }}
                                >
                                    <Button
                                        size="xs"
                                        variant="ghost"
                                        color="muted"
                                        aria-label={t('calculator.infoAriaLabel')}
                                        _hover={{ bgColor: "border" }}
                                        _open={{ bgColor: "border" }}
                                    >
                                        <MdInfoOutline />
                                    </Button>
                                </ToggleTip>
                            </Dialog.Header>

                            <Dialog.CloseTrigger asChild>
                                <CloseButton
                                    size="sm"
                                    variant="ghost"
                                    disabled={isLoading}
                                    aria-label={t('common.close')}
                                />
                            </Dialog.CloseTrigger>

                            <Dialog.Body>
                                <Stack gap={4}>
                                    {isBrs && (
                                        <Box
                                            borderWidth="1px"
                                            borderColor={brsUnavailable ? "danger" : "border"}
                                            borderRadius="control"
                                            p={3}
                                        >
                                            <Stack gap={1}>
                                                {isBrsLoading ? (
                                                    <Text fontWeight="semibold">
                                                        {t('calculator.brsWarningTitle')}
                                                    </Text>
                                                ) : brsWatermarkData && brsBrand ? (
                                                    <>
                                                        <Text fontWeight="semibold">
                                                            {t('calculator.brsWarningTitle')}
                                                        </Text>
                                                        <Text textStyle="bodySm" color="muted">
                                                            {t('calculator.brsWarningBody', { brand: brsBrand.name })}
                                                        </Text>
                                                    </>
                                                ) : (
                                                    <Text textStyle="bodySm" color="danger">
                                                        {t(brsErrorMessageKey(brsError))}
                                                    </Text>
                                                )}
                                            </Stack>
                                        </Box>
                                    )}

                                    <Field.Root>
                                        <Field.Label>{t('calculator.clientNameLabel')}</Field.Label>
                                        <Input
                                            placeholder={t('calculator.clientNamePlaceholder')}
                                            value={clientData.clientName}
                                            onChange={handleInputChange('clientName')}
                                            disabled={isLoading}
                                        />
                                        <Field.HelperText>{t('common.optional')}</Field.HelperText>
                                    </Field.Root>

                                    <Field.Root>
                                        <Field.Label>{t('calculator.farmNameLabel')}</Field.Label>
                                        <Input
                                            placeholder={t('calculator.farmNamePlaceholder')}
                                            value={clientData.farmName}
                                            onChange={handleInputChange('farmName')}
                                            disabled={isLoading}
                                        />
                                        <Field.HelperText>{t('common.optional')}</Field.HelperText>
                                    </Field.Root>
                                </Stack>
                            </Dialog.Body>

                            <Dialog.Footer gap={3}>
                                <Button
                                    variant="ghost"
                                    color="danger"
                                    onClick={resetForm}
                                    disabled={isLoading}
                                >
                                    {t('common.cancel')}
                                </Button>

                                <Button
                                    variant="ghost"
                                    color="primary"
                                    onClick={handleGenerate}
                                    loading={isLoading}
                                    disabled={isBrsLoading || brsUnavailable}
                                >
                                    {t('calculator.generateReport')}
                                </Button>
                            </Dialog.Footer>
                        </Dialog.Content>
                    </Dialog.Positioner>
                </Portal>
            </Dialog.Root>

            <PdfPreviewDialog
                open={Boolean(previewUrl)}
                blobUrl={previewUrl}
                isSharing={isSharing}
                isDownloading={isDownloading}
                onCancel={closePreview}
                onShare={handleShare}
                onDownload={handleDownload}
            />
        </>
    );
}
