import { Button, Dialog, Portal } from '@chakra-ui/react';
import { useLanguage } from '@/i18n';

interface PdfPreviewDialogProps {
    open: boolean;
    blobUrl: string | null;
    isSharing?: boolean;
    onCancel: () => void;
    onShare: () => void;
}

export function PdfPreviewDialog({
    open,
    blobUrl,
    isSharing = false,
    onCancel,
    onShare,
}: PdfPreviewDialogProps) {
    const { t } = useLanguage();

    return (
        <Dialog.Root
            open={open}
            onOpenChange={(e) => !isSharing && !e.open && onCancel()}
        >
            <Portal>
                <Dialog.Backdrop />
                <Dialog.Positioner>
                    <Dialog.Content maxH="90dvh" maxW="90vw" my="auto">
                        <Dialog.Header>
                            <Dialog.Title>{t('calculator.pdfPreviewTitle')}</Dialog.Title>
                        </Dialog.Header>

                        <Dialog.CloseTrigger disabled={isSharing} />

                        <Dialog.Body p={0}>
                            {blobUrl && (
                                <iframe
                                    src={blobUrl}
                                    title={t('calculator.pdfPreviewTitle')}
                                    style={{ width: '100%', height: '70dvh', border: 'none' }}
                                />
                            )}
                        </Dialog.Body>

                        <Dialog.Footer gap={3}>
                            <Button
                                variant="ghost"
                                color="danger"
                                onClick={onCancel}
                                disabled={isSharing}
                            >
                                {t('common.cancel')}
                            </Button>

                            <Button
                                variant="ghost"
                                color="primary"
                                onClick={onShare}
                                loading={isSharing}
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
