import { Box, Button, Dialog, Stack, Text } from "@chakra-ui/react";
import { useState } from "react";
import { FiTrash2 } from "react-icons/fi";

interface Props {
    open: boolean;
    onClose: () => void;
    onConfirm: () => void;
    isLoading: boolean;
}

export function DeleteAccountDialog({ open, onClose, onConfirm, isLoading }: Props) {
    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Dialog.Positioner>
                <Dialog.Backdrop />
                <Dialog.Content borderRadius="2xl" p={2} maxW="sm" w="full">
                    <Dialog.Header>
                        <Dialog.Title fontSize="lg" fontWeight="semibold">
                            Deletar conta
                        </Dialog.Title>
                    </Dialog.Header>
                    <Dialog.Body pt={4}>
                        <Stack gap={4}>
                            <Box
                                bg="red.50"
                                border="1px solid"
                                borderColor="red.200"
                                borderRadius="lg"
                                px={4}
                                py={3}
                            >
                                <Text fontSize="sm" color="red.800" fontWeight="medium">
                                    Esta ação é permanente!
                                </Text>
                                <Text fontSize="sm" color="red.700" mt={0.5}>
                                    Todos os seus dados serão removidos e não poderão ser recuperados.
                                </Text>
                            </Box>
                            <Text fontSize="sm" color="gray.600">
                                Tem certeza que deseja deletar sua conta?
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
                            Sim, deletar
                        </Button>
                    </Dialog.Footer>
                    <Dialog.CloseTrigger />
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root >
    );
}
