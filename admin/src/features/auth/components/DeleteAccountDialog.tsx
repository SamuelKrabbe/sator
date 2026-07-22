import { Box, Button, Dialog, Stack, Text } from "@chakra-ui/react";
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
            <Dialog.Positioner>
                <Dialog.Backdrop />
                <Dialog.Content borderRadius="2xl" p={2} maxW="sm" w="full">
                    <Dialog.Header>
                        <Dialog.Title fontSize="lg" fontWeight="semibold">
                            {t('deleteAccountDialog.title')}
                        </Dialog.Title>
                    </Dialog.Header>
                    <Dialog.Body pt={4}>
                        <Stack gap={4}>
                            <Box
                                bg={{ _light: "red.50", _dark: "red.900" }}
                                border="1px solid"
                                borderColor={{ _light: "red.200", _dark: "red.700" }}
                                borderRadius="lg"
                                px={4}
                                py={3}
                            >
                                <Text fontSize="sm" color={{ _light: "red.800", _dark: "red.200" }} fontWeight="medium">
                                    {t('deleteAccountDialog.warningTitle')}
                                </Text>
                                <Text fontSize="sm" color={{ _light: "red.700", _dark: "red.300" }} mt={0.5}>
                                    {t('deleteAccountDialog.warningBody')}
                                </Text>
                            </Box>
                            <Text fontSize="sm" color="muted">
                                {t('deleteAccountDialog.confirmQuestion')}
                            </Text>
                        </Stack>
                    </Dialog.Body>
                    <Dialog.Footer gap={3} pt={2}>
                        <Button
                            variant="ghost"
                            color="muted"
                            _hover={{ bg: "border" }}
                            onClick={() => onClose()}
                            disabled={isLoading}
                            flex={1}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            bg="red.500"
                            color="white"
                            _hover={{ bg: "red.600" }}
                            onClick={() => { onConfirm(); onClose(); }}
                            loading={isLoading}
                            flex={1}
                        >
                            {t('deleteAccountDialog.confirmButton')}
                        </Button>
                    </Dialog.Footer>
                    <Dialog.CloseTrigger />
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root >
    );
}
