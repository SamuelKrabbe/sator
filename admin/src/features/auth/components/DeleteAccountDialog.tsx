import { Box, Button, CloseButton, Dialog, Stack, Text, Portal } from "@chakra-ui/react";
import { useLanguage } from "@/i18n";

interface Props {
    open: boolean;
    onClose: () => void;
    onConfirm: () => void;
    isLoading: boolean;
}

export function DeleteAccountDialog({ open, onClose, onConfirm, isLoading }: Props) {
    const { t } = useLanguage();
    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Portal>
                <Dialog.Positioner>
                    <Dialog.Backdrop />
                    <Dialog.Content borderRadius="surface" p={2} maxW="sm" w="full">
                        <Dialog.Header>
                            <Dialog.Title>
                                {t('deleteAccountDialog.title')}
                            </Dialog.Title>
                        </Dialog.Header>
                        <Dialog.Body pt={4}>
                            <Stack gap={4}>
                                <Box
                                    bg="dangerContainer"
                                    border="1px solid"
                                    borderColor="danger"
                                    borderRadius="control"
                                    px={4}
                                    py={3}
                                    color="onDangerContainer"
                                >
                                    <Text textStyle="body" fontWeight="label">
                                        {t('deleteAccountDialog.warningTitle')}
                                    </Text>
                                    <Text textStyle="body" mt={1}>
                                        {t('deleteAccountDialog.warningBody')}
                                    </Text>
                                </Box>
                                <Text textStyle="body" color="muted">
                                    {t('deleteAccountDialog.confirmQuestion')}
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
                                {t('deleteAccountDialog.confirmButton')}
                            </Button>
                        </Dialog.Footer>
                        <Dialog.CloseTrigger asChild>
                            <CloseButton size="sm" variant="ghost" aria-label={t('common.close')}
                                disabled={isLoading} />
                        </Dialog.CloseTrigger>
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root >
    );
}
