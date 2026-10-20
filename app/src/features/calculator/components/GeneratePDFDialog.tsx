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
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { MdDescription } from "react-icons/md";
import { dismissSnackbar, toaster } from '@/components/ui';
import { type CultivarResponse, useCultivars } from '@/features/cultivars';
import { getCachedDetailsByCultivarID } from '@/features/cultivars/storage';
import type { StandardWithPms } from '@/features/standards';
import { useAuth } from '@/features/auth';
import { ClientNameField } from '@/features/history/components/ClientNameField';
import { useRecordNegotiation } from '@/features/negotiations';
import { rememberClient } from '@/features/history/storage/clientStorage';
import { useLanguage } from '@/i18n';
import { brsErrorMessageKey, usePdfWatermark } from '../hooks/usePdfWatermark';
import { usePdfLayout } from '../hooks/usePdfLayout';
import { ClientDataHeader } from './ClientDataHeader';
import { PdfLayoutField } from './PdfLayoutField';
import {
    type AreaResult,
    type FormState,
    type Result,
    isFormValid
} from "@/features/calculator";
import { PdfPreviewDialog } from './PdfPreviewDialog';
import type { BuiltPdf } from '@/lib/pdf';

interface ClientPdfDialogProps {
    spvResult: Result | null;
    spvFormState: FormState | null;
    spvAreaResult?: AreaResult | null;
    standards: StandardWithPms[];
    disabled?: boolean;
    /** Called only after the PDF actually reaches the user (share or download succeeded), with the names it carried. */
    onPdfDelivered?: (client: ClientData) => void;
    /**
     * Rebuilds a report from a stored history entry: no trigger and no form, the stored
     * names are used and generation starts at once. onDone fires when the flow ends.
     */
    reshare?: { clientData: ClientData; onDone: () => void };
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
    reshare,
}: ClientPdfDialogProps) {
    const { t, language } = useLanguage();
    const { cultivars } = useCultivars();
    const { brand } = useAuth();
    const recordNegotiation = useRecordNegotiation();

    const [isOpen, setIsOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [isSharing, setIsSharing] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const [clientData, setClientData] = useState<ClientData>(emptyClientData);
    const { layout, chooseLayout, reloadLayout } = usePdfLayout();
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const builtPdfRef = useRef<BuiltPdf | null>(null);

    // Both lists are replaced wholesale by an SSE sync. Frozen for the length of the
    // flow, or one landing mid-dialog moves the watermark under the report being made.
    const openSnapshotRef = useRef<{ cultivar: CultivarResponse | undefined; standards: StandardWithPms[] } | null>(null);
    const liveCultivar = cultivars.find(c => c.name === spvFormState?.cultivarName);
    const snapshot = isOpen || previewUrl ? openSnapshotRef.current : null;

    const selectedCultivar = snapshot ? snapshot.cultivar : liveCultivar;
    const activeStandards = snapshot ? snapshot.standards : standards;
    const isBrs = selectedCultivar?.is_brs ?? false;

    const openDialog = () => {
        openSnapshotRef.current = { cultivar: liveCultivar, standards };
        reloadLayout();
        setIsOpen(true);
    };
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

    const rememberTypedClient = () => {
        if (reshare || !brand || !clientData.clientName.trim()) return;
        rememberClient(brand.id, clientData.clientName, clientData.farmName).catch((error: unknown) => {
            console.warn('[history] could not remember the client', error);
        });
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
        reshare?.onDone();
    };

    const cancelPreview = () => {
        closePreview();
        reshare?.onDone();
    };

    // Every delivery is a negotiation, reshares included; the history only skips the freeze.
    const recordDelivery = (delivery: 'shared' | 'downloaded', client: ClientData) => {
        if (!spvResult || !spvFormState) return;
        recordNegotiation({
            kind: 'calculation',
            format: 'pdf',
            delivery,
            client,
            entries: [{
                form: spvFormState,
                result: spvResult,
                standardName:
                    spvFormState.cultivarStandard === 'other'
                        ? t('calculator.standardOther')
                        : (activeStandards.find((standard) => standard.id === spvFormState.cultivarStandard)?.name ?? ''),
                areaHa: spvAreaResult?.areaHa ?? null,
            }],
        });
    };

    // True once the preview is up, so a caller owning the flow knows when it has ended early.
    const handleGenerate = async (): Promise<boolean> => {
        if (!spvResult || !spvFormState) {
            toaster.create({
                title: t('calculator.calculateBeforePdfToast'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            return false;
        }

        // A stored entry is valid by construction, and its standard survives only as a name.
        if (!reshare && !isFormValid(spvFormState, selectedCultivar, activeStandards, language)) {
            toaster.create({
                title: t('calculator.fillAllFieldsPdfToast'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            return false;
        }

        if (isBrs && !brsWatermarkData) {
            toaster.create({
                title: t(brsErrorMessageKey(brsError)),
                type: "error",
                duration: 4000,
                closable: true,
            });
            return false;
        }

        const typedClient = reshare ? reshare.clientData : clientData;

        try {
            setIsLoading(true);

            const { buildPdfDocument } = await import("@/lib/pdf");
            const { watermarkData, watermarkFallbacks, footerItems } = await resolveForGeneration();
            // Read at build time: a reshare builds on mount, before any effect could have loaded it.
            const cultivarDetails = selectedCultivar
                ? await getCachedDetailsByCultivarID(selectedCultivar.id).catch((error: unknown) => {
                    console.warn('[pdf] could not read the cultivar profile; the report goes without it', error);
                    return null;
                })
                : null;

            const built = await buildPdfDocument(
                spvResult,
                spvFormState,
                typedClient,
                watermarkData,
                watermarkFallbacks,
                language,
                activeStandards,
                spvAreaResult ?? undefined,
                footerItems,
                layout,
                cultivarDetails,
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
                return false;
            }

            builtPdfRef.current = built;
            // On generation, not delivery: the names were typed for this report either way.
            rememberTypedClient();
            setPreviewUrl(URL.createObjectURL(built.doc.output('blob')));
            setIsOpen(false);
            return true;
        } catch (error) {
            toaster.create({
                title: t('calculator.pdfErrorToast'),
                description: t('common.tryAgain'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            console.error(error);
            return false;
        } finally {
            setIsLoading(false);
        }
    };

    // An effect event, so the stale-closure lint has nothing to chase: it reads the
    // render it was started in, which is the one where the BRS lookup has settled.
    const startReshare = useEffectEvent(async () => {
        openSnapshotRef.current = { cultivar: liveCultivar, standards };
        const started = await handleGenerate();
        // The owner's "Preparando o PDF" would otherwise sit over the preview's share button.
        dismissSnackbar();
        if (!started) reshare?.onDone();
    });
    const startedReshareRef = useRef(false);
    const isReshare = reshare !== undefined;
    useEffect(() => {
        if (!isReshare || startedReshareRef.current || isBrsLoading) return;
        startedReshareRef.current = true;
        void startReshare();
    }, [isReshare, isBrsLoading]);

    const handleShare = async () => {
        if (!builtPdfRef.current) {
            return;
        }

        try {
            setIsSharing(true);

            const { shareOrDownloadPdf } = await import("@/lib/pdf");
            const { outcome, messageCopied } = await shareOrDownloadPdf(builtPdfRef.current);
            // A dismissed share sheet delivered nothing: keep the preview and the form.
            if (outcome === 'cancelled') return;

            toaster.create({
                title: t('calculator.pdfSuccessToast'),
                ...(messageCopied && { description: t('pdf.messageCopiedHint') }),
                type: "success",
                duration: 3000,
                closable: true,
            });

            const delivered = reshare ? reshare.clientData : clientData;
            recordDelivery(outcome === 'downloaded' ? 'downloaded' : 'shared', delivered);
            resetForm();
            if (!reshare) onPdfDelivered?.(delivered);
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

            const { downloadPdfWithMessage } = await import("@/lib/pdf");
            const { messageCopied } = await downloadPdfWithMessage(builtPdfRef.current);

            toaster.create({
                title: t('calculator.pdfSuccessToast'),
                ...(messageCopied && { description: t('pdf.messageCopiedHint') }),
                type: "success",
                duration: 3000,
                closable: true,
            });

            const delivered = reshare ? reshare.clientData : clientData;
            recordDelivery('downloaded', delivered);
            resetForm();
            if (!reshare) onPdfDelivered?.(delivered);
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
            {!reshare && <Button
                size="md"
                width="full"
                minH={12}
                // Beside the summary in a 360px card, md's 16px sides clipped the label.
                px={3}
                bg={{ _light: "pasture.600", _dark: "pasture.400" }}
                color={{ _light: "white", _dark: "gray.900" }}
                fontWeight="semibold"
                borderRadius="control"
                _hover={{ bg: { _light: "pasture.700", _dark: "pasture.300" } }}
                _active={{ bg: { _light: "pasture.800", _dark: "pasture.500" } }}
                disabled={disabled}
                onClick={openDialog}
            >
                <MdDescription />
                {t('common.exportPdf')}
            </Button>}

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
                            <ClientDataHeader />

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

                                    <ClientNameField
                                        value={clientData.clientName}
                                        onChange={(clientName) => setClientData(prev => ({ ...prev, clientName }))}
                                        onPick={setClientData}
                                        disabled={isLoading}
                                    />

                                    <Field.Root>
                                        <Field.Label textStyle="label" color="muted" mb={2}>{t('calculator.farmNameLabel')}</Field.Label>
                                        <Input
                                            h={12}
                                            px={2}
                                            borderRadius="control"
                                            borderColor="border"
                                            textStyle="body"
                                            color="text"
                                            _hover={{ borderColor: 'outline' }}
                                            placeholder={t('calculator.farmNamePlaceholder')}
                                            value={clientData.farmName}
                                            onChange={handleInputChange('farmName')}
                                            disabled={isLoading}
                                        />
                                        <Field.HelperText>{t('common.optional')}</Field.HelperText>
                                    </Field.Root>

                                    <Text textStyle="bodySm" color="muted">
                                        {t('history.clientDataNotice')}
                                    </Text>

                                    <PdfLayoutField value={layout} onChange={chooseLayout} disabled={isLoading} />
                                </Stack>
                            </Dialog.Body>

                            <Dialog.Footer gap={3}>
                                <Button
                                    variant="ghost"
                                    color="text"
                                    minH={12}
                                    onClick={resetForm}
                                    disabled={isLoading}
                                >
                                    {t('common.cancel')}
                                </Button>

                                <Button
                                    variant="ghost"
                                    color="primary"
                                    minH={12}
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
                onCancel={cancelPreview}
                onShare={handleShare}
                onDownload={handleDownload}
            />
        </>
    );
}
