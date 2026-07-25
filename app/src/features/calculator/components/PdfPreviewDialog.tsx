import { Button, Dialog, HStack, Portal } from '@chakra-ui/react';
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
                                <iframe
                                    src={blobUrl}
                                    title={t('calculator.pdfPreviewTitle')}
                                    style={{ width: '100%', height: '70dvh', border: 'none' }}
                                />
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
