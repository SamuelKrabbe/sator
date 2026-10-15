import { Button, CloseButton, Dialog, Stack, Text, Portal } from "@chakra-ui/react";
import { useLanguage } from "@/i18n";

interface Props {
    open: boolean;
    onClose: () => void;
    onConfirm: () => void;
    isLoading: boolean;
}

export function RemoveAvatarDialog({ open, onClose, onConfirm, isLoading }: Props) {
    const { t } = useLanguage();
    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Portal>
                <Dialog.Positioner>
                    <Dialog.Backdrop />
                    <Dialog.Content borderRadius="surface" p={2} maxW="sm" w="full">
                        <Dialog.Header>
                            <Dialog.Title>
                                {t('removeAvatarDialog.title')}
                            </Dialog.Title>
                        </Dialog.Header>
                        <Dialog.Body pt={4}>
                            <Stack gap={4}>
                                <Text textStyle="body" color="muted">
                                    {t('removeAvatarDialog.body')}
                                </Text>
                            </Stack>
                        </Dialog.Body>
                        <Dialog.Footer gap={3} pt={2}>
                            <Button
                                variant="ghost"
                                color="muted"
                                _hover={{ bg: "border", color: "text" }}
                                onClick={() => onClose()}
                                disabled={isLoading}
                                flex={1}
                            >
                                {t('common.cancel')}
                            </Button>
                            <Button
                                bg="danger"
                                color="onDanger"
                                _hover={{ bg: "danger.hover" }}
                                onClick={() => { onConfirm(); onClose(); }}
                                loading={isLoading}
                                flex={1}
                            >
                                {t('removeAvatarDialog.confirmButton')}
                            </Button>
                        </Dialog.Footer>
                        <Dialog.CloseTrigger asChild>
                            <CloseButton size="sm" variant="ghost" aria-label={t('common.close')}
                                disabled={isLoading} />
                        </Dialog.CloseTrigger>
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    );
}
