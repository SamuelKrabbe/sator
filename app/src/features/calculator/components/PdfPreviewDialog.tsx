import { Button, Dialog, Portal } from '@chakra-ui/react';
import { useLanguage } from '@/i18n';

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
            open={open}
            onOpenChange={(e) => !isBusy && !e.open && onCancel()}
        >
            <Portal>
                <Dialog.Backdrop />
                <Dialog.Positioner>
                    <Dialog.Content maxH="90dvh" maxW="90vw" my="auto">
                        <Dialog.Header>
                            <Dialog.Title>{t('calculator.pdfPreviewTitle')}</Dialog.Title>
                        </Dialog.Header>

                        <Dialog.CloseTrigger disabled={isBusy} />

                        <Dialog.Body p={0}>
                            {blobUrl && (
                                <iframe
                                    src={blobUrl}
                                    title={t('calculator.pdfPreviewTitle')}
                                    style={{ width: '100%', height: '70dvh', border: 'none' }}
                                />
                            )}
                        </Dialog.Body>

                        <Dialog.Footer gap={3} flexWrap="wrap">
                            <Button
                                variant="ghost"
                                color="danger"
                                onClick={onCancel}
                                disabled={isBusy}
                            >
                                {t('common.cancel')}
                            </Button>

                            <Button
                                variant="outline"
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
                        </Dialog.Footer>
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    );
}
