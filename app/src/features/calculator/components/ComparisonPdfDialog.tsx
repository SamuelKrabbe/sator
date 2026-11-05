import { Box, Button, CloseButton, Dialog, Field, Input, Portal, Stack, Text } from '@chakra-ui/react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { MdDescription } from 'react-icons/md';
import { dismissSnackbar, toaster } from '@/components/ui';
import { useCultivars } from '@/features/cultivars';
import { useAuth } from '@/features/auth';
import { ClientNameField } from '@/features/history/components/ClientNameField';
import { rememberClient } from '@/features/history/storage/clientStorage';
import { parseEntryArea, useRecordNegotiation } from '@/features/negotiations';
import { useLanguage } from '@/i18n';
import type { BuiltPdf } from '@/lib/pdf';
import { brsErrorMessageKey, usePdfWatermark } from '../hooks/usePdfWatermark';
import { usePdfLayout } from '../hooks/usePdfLayout';
import { ClientDataHeader } from './ClientDataHeader';
import { PdfLayoutField } from './PdfLayoutField';
import { PdfPreviewDialog } from './PdfPreviewDialog';
import type { ClientData } from './GeneratePDFDialog';
import type { ComparisonEntry } from '../types';

interface ComparisonPdfDialogProps {
    entries: ComparisonEntry[];
    /** Chamado só depois que o PDF chega de fato ao usuário (compartilhado ou baixado), com os nomes que levou. */
    onPdfDelivered?: (client: ClientData) => void;
    /**
     * Refaz um relatório de uma entrada salva no histórico: sem gatilho nem formulário, usa
     * os nomes salvos e gera na hora. onDone dispara quando o fluxo termina.
     */
    reshare?: { clientData: ClientData; onDone: () => void };
}

const emptyClientData: ClientData = { clientName: '', farmName: '' };

export function ComparisonPdfDialog({ entries, onPdfDelivered, reshare }: ComparisonPdfDialogProps) {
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

    const [a, b] = entries;
    // Um cultivar BRS em qualquer lado põe o documento inteiro sob as regras da marca
    // licenciada; não existe relatório meio licenciado.
    const liveIsBrs = entries.some(
        (entry) => cultivars.find((c) => c.name === entry.cultivarName)?.is_brs ?? false,
    );

    // Congelado durante o fluxo: um sync SSE troca a lista de cultivares inteira, e um
    // que chegue com o diálogo aberto troca a marca d'água sob o relatório.
    const openIsBrsRef = useRef(false);
    const isBrs = isOpen || previewUrl ? openIsBrsRef.current : liveIsBrs;

    const openDialog = () => {
        openIsBrsRef.current = liveIsBrs;
        reloadLayout();
        setIsOpen(true);
    };
    const { brsError, isBrsLoading, brsUnavailable, resolveForGeneration } = usePdfWatermark(isBrs);

    const handleInputChange =
        (field: keyof ClientData) => (e: React.ChangeEvent<HTMLInputElement>) => {
            setClientData((prev) => ({ ...prev, [field]: e.target.value }));
        };

    const rememberTypedClient = () => {
        if (reshare || !brand || !clientData.clientName.trim()) return;
        rememberClient(brand.id, clientData.clientName, clientData.farmName).catch((error: unknown) => {
            console.warn('[history] could not remember the client', error);
        });
    };

    const closePreview = () => {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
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

    const reportFailure = (title: string) => {
        toaster.create({
            title,
            description: t('common.tryAgain'),
            type: 'error',
            duration: 4000,
            closable: true,
        });
    };

    // Toda entrega é uma negociação, reenvios inclusos; o histórico só pula o congelamento.
    const recordDelivery = (delivery: 'shared' | 'downloaded', client: ClientData) => {
        if (!a || !b) return;
        recordNegotiation({
            kind: 'comparison',
            format: 'pdf',
            delivery,
            client,
            // A e B do próprio PDF, que é a ordem de inclusão: os relatórios contam a posição 0.
            entries: [a, b].map((entry) => ({
                form: entry.form,
                result: entry.result,
                standardName: entry.standardName,
                areaHa: parseEntryArea(entry.areaHa, language),
            })),
        });
    };

    // true quando a prévia abre, para quem controla o fluxo saber quando ele terminou cedo.
    const handleGenerate = async (): Promise<boolean> => {
        if (!a || !b) return false;

        if (brsUnavailable) {
            toaster.create({
                title: t(brsErrorMessageKey(brsError)),
                type: 'error',
                duration: 4000,
                closable: true,
            });
            return false;
        }

        const typedClient = reshare ? reshare.clientData : clientData;

        try {
            setIsLoading(true);

            const { buildComparisonPdf } = await import('@/lib/pdf');
            const { watermarkData, watermarkFallbacks, footerItems } = await resolveForGeneration();

            const built = await buildComparisonPdf(
                a,
                b,
                typedClient,
                watermarkData,
                watermarkFallbacks,
                language,
                footerItems,
                layout,
            );

            if (!built) {
                toaster.create({
                    title: t('calculator.brsUnavailable'),
                    type: 'error',
                    duration: 4000,
                    closable: true,
                });
                return false;
            }

            builtPdfRef.current = built;
            // Na geração, não na entrega: os nomes foram digitados para este relatório de todo jeito.
            rememberTypedClient();
            setPreviewUrl(URL.createObjectURL(built.doc.output('blob')));
            setIsOpen(false);
            return true;
        } catch (error) {
            reportFailure(t('calculator.pdfErrorToast'));
            console.error(error);
            return false;
        } finally {
            setIsLoading(false);
        }
    };

    // Um effect event, para o lint de closure obsoleta não ter o que perseguir: lê o
    // render em que começou, aquele em que a busca BRS já assentou.
    const startReshare = useEffectEvent(async () => {
        openIsBrsRef.current = liveIsBrs;
        const started = await handleGenerate();
        // O "Preparando o PDF" do dono ficaria por cima do botão de compartilhar da prévia.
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
        if (!builtPdfRef.current) return;

        try {
            setIsSharing(true);
            const { shareOrDownloadPdf } = await import('@/lib/pdf');
            const { outcome, messageCopied } = await shareOrDownloadPdf(builtPdfRef.current);
            // Uma folha de compartilhamento dispensada não entregou nada: mantém a prévia aberta.
            if (outcome === 'cancelled') return;

            toaster.create({
                title: t('calculator.pdfSuccessToast'),
                ...(messageCopied && { description: t('pdf.messageCopiedHint') }),
                type: 'success',
                duration: 3000,
                closable: true,
            });
            const delivered = reshare ? reshare.clientData : clientData;
            recordDelivery(outcome === 'downloaded' ? 'downloaded' : 'shared', delivered);
            resetForm();
            if (!reshare) onPdfDelivered?.(delivered);
        } catch (error) {
            reportFailure(t('calculator.pdfErrorToast'));
            console.error(error);
        } finally {
            setIsSharing(false);
        }
    };

    const handleDownload = async () => {
        if (!builtPdfRef.current) return;

        try {
            setIsDownloading(true);
            const { downloadPdfWithMessage } = await import('@/lib/pdf');
            const { messageCopied } = await downloadPdfWithMessage(builtPdfRef.current);

            toaster.create({
                title: t('calculator.pdfSuccessToast'),
                ...(messageCopied && { description: t('pdf.messageCopiedHint') }),
                type: 'success',
                duration: 3000,
                closable: true,
            });
            const delivered = reshare ? reshare.clientData : clientData;
            recordDelivery('downloaded', delivered);
            resetForm();
            if (!reshare) onPdfDelivered?.(delivered);
        } catch (error) {
            reportFailure(t('calculator.pdfErrorToast'));
            console.error(error);
        } finally {
            setIsDownloading(false);
        }
    };

    return (
        <>
            {!reshare && (
                <Button
                    size="sm"
                    minH={12}
                    w="full"
                    bg="primary"
                    color="onPrimary"
                    borderRadius="control"
                    _hover={{ bg: 'primaryHover' }}
                    disabled={!a || !b}
                    onClick={openDialog}
                >
                    <MdDescription />
                    {t('common.exportPdf')}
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
                                    {brsUnavailable && (
                                        <Box
                                            borderWidth="1px"
                                            borderColor="danger"
                                            borderRadius="control"
                                            p={3}
                                        >
                                            <Text textStyle="bodySm" color="danger">
                                                {t(brsErrorMessageKey(brsError))}
                                            </Text>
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
                                    onClick={() => void handleGenerate()}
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
