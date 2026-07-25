import { Button, Dialog, HStack, Portal, Text } from '@chakra-ui/react';
import { useLanguage } from '@/i18n';

// Firefox has no `pdfViewerEnabled` property, so treat "unknown" as supported
// and only bail out on an explicit `false` (Chromium-based mobile browsers /
// standalone PWAs without a PDF plugin, e.g. MIUI browser).
const canPreviewPdfInline =
    typeof navigator === 'undefined' || navigator.pdfViewerEnabled !== false;

interface PdfPreviewDialogProps {
    open: boolean;
    blobUrl: string | null;
    isSharing?: boolean;
    isDownloading?: boolean;
    onCancel: () => void;
    onShare: () => void;
    onDownload: () => void;
}

export function PdfPreviewDialog({
    open,
    blobUrl,
    isSharing = false,
    isDownloading = false,
    onCancel,
    onShare,
    onDownload,
}: PdfPreviewDialogProps) {
    const { t } = useLanguage();
    const isBusy = isSharing || isDownloading;

    return (
        <Dialog.Root
            placement="center"
            scrollBehavior="inside"
            open={open}
            onOpenChange={(e) => !isBusy && !e.open && onCancel()}
        >
            <Portal>
                <Dialog.Backdrop />
                <Dialog.Positioner>
                    <Dialog.Content maxH="90dvh" maxW="90vw">
                        <Dialog.Header>
                            <Dialog.Title>{t('calculator.pdfPreviewTitle')}</Dialog.Title>
                        </Dialog.Header>

                        <Dialog.CloseTrigger disabled={isBusy} />

                        <Dialog.Body p={0}>
                            {blobUrl && (
                                canPreviewPdfInline ? (
                                    <iframe
                                        src={blobUrl}
                                        title={t('calculator.pdfPreviewTitle')}
                                        style={{ width: '100%', height: '70dvh', border: 'none' }}
                                    />
                                ) : (
                                    <Text color="muted" p={4} textAlign="center">
                                        {t('calculator.pdfPreviewUnsupported')}
                                    </Text>
                                )
                            )}
                        </Dialog.Body>

                        <Dialog.Footer gap={2} justifyContent="space-between">
                            <Button
                                variant="ghost"
                                color="danger"
                                onClick={onCancel}
                                disabled={isBusy}
                            >
                                {t('common.cancel')}
                            </Button>

                            <HStack gap={2}>
                                <Button
                                    variant="ghost"
                                    color="primary"
                                    onClick={onDownload}
                                    loading={isDownloading}
                                    disabled={isSharing}
                                >
                                    {t('calculator.pdfPreviewDownload')}
                                </Button>

                                <Button
                                    variant="ghost"
                                    color="primary"
                                    onClick={onShare}
                                    loading={isSharing}
                                    disabled={isDownloading}
                                >
                                    {t('calculator.pdfPreviewShare')}
                                </Button>
                            </HStack>
                        </Dialog.Footer>
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    );
}
