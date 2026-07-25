import {
    Button,
    IconButton,
    Dialog,
    Input,
    Stack,
    Field,
    Portal,
    Text,
    useBreakpointValue,
} from '@chakra-ui/react';
import { useRef, useState } from 'react';
import { LuInfo } from "react-icons/lu";
import { FaRegFilePdf } from "react-icons/fa6";
import { FaIdCard } from "react-icons/fa";
import { ToggleTip, toaster } from '@/components/ui';
import { useAuth } from '@/features/auth';
import { getPartnerByID } from "@/features/partners";
import { getImageURL } from "@/features/images";
import { useLanguage } from '@/i18n';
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
    disabled?: boolean;
    variant?: 'compact' | 'full';
}

export interface ClientData {
    clientName: string;
    farmName: string;
}

const emptyClientData: ClientData = {
    clientName: '',
    farmName: ''
};

 export interface WatermarkData {
    partnerLogoUrl: string;
    partnerBrandLogoUrl: string;
} 

export function GeneratePdfDialog({
    spvResult,
    spvFormState,
    spvAreaResult = null,
    disabled = false,
    variant = 'compact'
}: ClientPdfDialogProps) {
    const { brand } = useAuth();
    const { t, language } = useLanguage();

    const [isOpen, setIsOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [isSharing, setIsSharing] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const [clientData, setClientData] = useState<ClientData>(emptyClientData);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const builtPdfRef = useRef<BuiltPdf | null>(null);

    const isMobile = useBreakpointValue({ base: true, md: false });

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

        if (!isFormValid(spvFormState)) {
            toaster.create({
                title: t('calculator.fillAllFieldsPdfToast'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            return;
        }

        try {
            setIsLoading(true);

            let partnerLogoUrl = '';
            if (brand?.partner_id) {
                try {
                    const partnerData = await getPartnerByID(brand.partner_id);
                    if (partnerData?.logo_image_id) {
                        partnerLogoUrl = (await getImageURL(partnerData.logo_image_id)).url;
                    }
                } catch (apiError) {
                    console.warn(
                      "Unable to retrieve partner data for the watermark:",
                      apiError
                    );
                }
            }

            let partnerBrandLogoUrl = '';
            if (brand?.logo_image_id) {
                try {
                    partnerBrandLogoUrl = (await getImageURL(brand.logo_image_id)).url;
                } catch (apiError) {
                    console.warn(
                      "Unable to retrieve brand logo for the watermark:",
                      apiError
                    );
                }
            }

            const watermarkData: WatermarkData = {
                partnerLogoUrl: partnerLogoUrl,
                partnerBrandLogoUrl: partnerBrandLogoUrl
            };

            const { buildPdfDocument } = await import("@/lib/pdf");

            const built = await buildPdfDocument(
                spvResult,
                spvFormState,
                clientData,
                watermarkData,
                language,
                spvAreaResult ?? undefined,
            );

            if (!built) {
                return;
            }

            builtPdfRef.current = built;
            setPreviewUrl(URL.createObjectURL(built.doc.output('blob')));
            setIsOpen(false);
        } catch (error) {
            toaster.create({
                title: t('calculator.pdfErrorToast'),
                description: t('calculator.pdfErrorDescription'),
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
        } catch (error) {
            toaster.create({
                title: t('calculator.pdfErrorToast'),
                description: t('calculator.pdfErrorDescription'),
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
        } catch (error) {
            toaster.create({
                title: t('calculator.pdfErrorToast'),
                description: t('calculator.pdfErrorDescription'),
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
            {variant === 'full' ? (
                <Button
                    size="md"
                    width="full"
                    bg={{ _light: "pasture.600", _dark: "pasture.400" }}
                    color={{ _light: "white", _dark: "gray.900" }}
                    fontWeight="semibold"
                    borderRadius="lg"
                    _hover={{ bg: { _light: "pasture.700", _dark: "pasture.300" } }}
                    _active={{ bg: { _light: "pasture.800", _dark: "pasture.500" } }}
                    disabled={disabled}
                    onClick={() => setIsOpen(true)}
                >
                    <FaRegFilePdf />
                    {t('calculator.generatePdf')}
                </Button>
            ) : isMobile ? (
                <IconButton
                    aria-label={t('calculator.generatePdf')}
                    size="md"
                    variant="ghost"
                    color={{ _light: "pasture.700", _dark: "pasture.400" }}
                    _hover={{ bgColor: { _light: "pasture.50", _dark: "pasture.900" } }}
                    disabled={disabled}
                    onClick={() => setIsOpen(true)}
                >
                    <FaRegFilePdf />
                </IconButton>
            ) : (
                <Button
                    size="md"
                    variant="solid"
                    color={{ _light: "pasture.700", _dark: "pasture.400" }}
                    _hover={{ bgColor: { _light: "pasture.50", _dark: "pasture.900" } }}
                    disabled={disabled}
                    onClick={() => setIsOpen(true)}
                >
                    <FaRegFilePdf />
                    {t('calculator.generatePdf')}
                </Button>
            )}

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
                                <FaIdCard />
                                <Text fontWeight="semibold">
                                    {t('calculator.clientDataTitle')}
                                </Text>

                                <ToggleTip
                                    content={t('calculator.clientDataTooltip')}
                                    contentProps={{
                                        bg: "surface",
                                        color: "text",
                                        px: 3,
                                        py: 2,
                                        borderRadius: "md",
                                        fontSize: "sm",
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
                                        <LuInfo />
                                    </Button>
                                </ToggleTip>
                            </Dialog.Header>

                            <Dialog.CloseTrigger disabled={isLoading} />

                            <Dialog.Body>
                                <Stack gap={4}>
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
                                >
                                    {t('calculator.generatePdf')}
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
