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
import { useEffect, useRef, useState } from 'react';
import { MdInfoOutline, MdDescription, MdBadge } from "react-icons/md";
import { ToggleTip, toaster } from '@/components/ui';
import { useAuth, SessionExpiredError } from '@/features/auth';
import { getPartnerByID } from "@/features/partners";
import { getImageURL } from "@/features/images";
import { useCultivars } from '@/features/cultivars';
import type { StandardWithPms } from '@/features/standards';
import { getBrsBrand, type BrsBrand } from '@/features/brs';
import { useLanguage } from '@/i18n';
import {
    type AreaResult,
    type FormState,
    type Result,
    isFormValid
} from "@/features/calculator";
import { PdfPreviewDialog } from './PdfPreviewDialog';
import type { BuiltPdf, WatermarkData, WatermarkFallbacks } from '@/lib/pdf';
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

type BrsError = 'unconfigured' | 'logo-failed' | 'session-expired' | null;

// `calculator.brsUnavailable` ("no licensed brand configured") only actually
// matches one of the three ways BRS resolution can fail — this maps each to
// its own copy so the message the user sees always names the real cause.
function brsErrorMessageKey(
    error: BrsError
): 'calculator.brsUnavailable' | 'calculator.brsLogoUnavailable' | 'common.sessionExpiredToast' {
    if (error === 'logo-failed') return 'calculator.brsLogoUnavailable';
    if (error === 'session-expired') return 'common.sessionExpiredToast';
    return 'calculator.brsUnavailable';
}

export function GeneratePdfDialog({
    spvResult,
    spvFormState,
    spvAreaResult = null,
    standards,
    disabled = false,
    onPdfDelivered,
}: ClientPdfDialogProps) {
    const { brand } = useAuth();
    const { t, language } = useLanguage();
    const { cultivars } = useCultivars();

    const [isOpen, setIsOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [isSharing, setIsSharing] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const [clientData, setClientData] = useState<ClientData>(emptyClientData);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [brsBrand, setBrsBrand] = useState<BrsBrand | null>(null);
    const [brsWatermarkData, setBrsWatermarkData] = useState<WatermarkData | null>(null);
    const [brsError, setBrsError] = useState<BrsError>(null);
    const [isBrsLoading, setIsBrsLoading] = useState(false);
    const builtPdfRef = useRef<BuiltPdf | null>(null);

    const selectedCultivar = cultivars.find(c => c.name === spvFormState?.cultivarName);
    const isBrs = selectedCultivar?.is_brs ?? false;

    // Pre-flight resolution of the licensed BRS brand: this must be known
    // before the user clicks Generate, so the button's disabled state and
    // the warning shown below are correct from the moment a BRS cultivar is
    // selected, not only after a failed generation attempt.
    useEffect(() => {
        if (!isBrs) {
            setBrsBrand(null);
            setBrsWatermarkData(null);
            setBrsError(null);
            setIsBrsLoading(false);
            return;
        }

        let cancelled = false;
        setIsBrsLoading(true);
        setBrsBrand(null);
        setBrsWatermarkData(null);
        setBrsError(null);

        (async () => {
            try {
                const resolvedBrand = await getBrsBrand(brand?.id ?? '');
                if (cancelled) return;
                setBrsBrand(resolvedBrand);

                if (!resolvedBrand) {
                    setBrsError('unconfigured');
                    return;
                }

                let partnerBrandLogoUrl = '';
                try {
                    partnerBrandLogoUrl = (await getImageURL(resolvedBrand.brand_logo_image_id)).url;
                } catch (apiError) {
                    console.warn("Unable to retrieve the BRS brand logo:", apiError);
                }

                if (cancelled) return;

                if (!partnerBrandLogoUrl) {
                    setBrsError('logo-failed');
                    return;
                }

                // partnerLogoUrl is filled in at generate time from the
                // session's own partner; only the brand logo is resolved here.
                setBrsWatermarkData({ partnerLogoUrl: '', partnerBrandLogoUrl });
            } catch (error) {
                if (cancelled) return;
                setBrsBrand(null);
                setBrsWatermarkData(null);
                if (error instanceof SessionExpiredError) {
                    setBrsError('session-expired');
                } else {
                    console.warn("Unable to resolve the BRS brand watermark:", error);
                    setBrsError('unconfigured');
                }
            } finally {
                if (!cancelled) setIsBrsLoading(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [isBrs, brand?.id]);

    const brsUnavailable = isBrs && !isBrsLoading && !brsWatermarkData;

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

            const { buildPdfDocument, resolveWatermark, BUNDLED_WATERMARK_FALLBACKS } =
                await import("@/lib/pdf");

            // The issuing partner is the logged-in user's own on every
            // report, BRS or not — only the brand mark differs.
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
            if (!isBrs && brand?.logo_image_id) {
                try {
                    partnerBrandLogoUrl = (await getImageURL(brand.logo_image_id)).url;
                } catch (apiError) {
                    console.warn(
                      "Unable to retrieve brand logo for the watermark:",
                      apiError
                    );
                }
            }

            const sessionWatermark: WatermarkData = { partnerLogoUrl, partnerBrandLogoUrl };

            // isBrs && !brsWatermarkData already returned above, and
            // resolveWatermark only returns null in exactly that
            // combination — so this is always non-null here.
            const watermarkData = resolveWatermark(isBrs, sessionWatermark, brsWatermarkData)!;

            const watermarkFallbacks: WatermarkFallbacks = isBrs
                // The licensed brand logo has no fallback on purpose: an
                // approximate brand mark on a BRS report is the exact
                // compliance failure this feature exists to prevent, so
                // generation aborts instead. The partner logo is the user's
                // own either way, so it degrades to the bundled art like any
                // other report.
                ? { partnerLogo: BUNDLED_WATERMARK_FALLBACKS.partnerLogo, partnerBrandLogo: null }
                : BUNDLED_WATERMARK_FALLBACKS;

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
