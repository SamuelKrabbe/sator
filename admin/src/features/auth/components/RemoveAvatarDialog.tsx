import { Button, Dialog, Stack, Text } from "@chakra-ui/react";

interface Props {
    open: boolean;
    onClose: () => void;
    onConfirm: () => void;
    isLoading: boolean;
}

export function RemoveAvatarDialog({ open, onClose, onConfirm, isLoading }: Props) {
    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Dialog.Positioner>
                <Dialog.Backdrop />
                <Dialog.Content borderRadius="2xl" p={2} maxW="sm" w="full">
                    <Dialog.Header>
                        <Dialog.Title fontSize="lg" fontWeight="semibold">
                            Remover foto de perfil
                        </Dialog.Title>
                    </Dialog.Header>
                    <Dialog.Body pt={4}>
                        <Stack gap={4}>
                            <Text fontSize="sm" color="gray.600">
                                Tem certeza que deseja remover sua foto de perfil? Você poderá enviar uma nova a qualquer momento.
                            </Text>
                        </Stack>
                    </Dialog.Body>
                    <Dialog.Footer gap={3} pt={2}>
                        <Button
                            variant="ghost"
                            color="gray.600"
                            _hover={{ bg: "gray.100" }}
                            onClick={() => onClose()}
                            disabled={isLoading}
                            flex={1}
                        >
                            Cancelar
                        </Button>
                        <Button
                            bg="red.500"
                            color="white"
                            _hover={{ bg: "red.600" }}
                            onClick={() => { onConfirm(); onClose(); }}
                            loading={isLoading}
                            flex={1}
                        >
                            Sim, remover
                        </Button>
                    </Dialog.Footer>
                    <Dialog.CloseTrigger />
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root>
    );
}
