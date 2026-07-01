import {
    Dialog,
    Button,
    Stack,
    Field,
    NativeSelect,
    Text,
    Box,
} from "@chakra-ui/react";
import { useState } from "react";
import type { TransferOwnershipRequest } from "@/features/system/types";
import { useAuth } from "@/features/auth/context";
import { useUsers } from "@/features/users/hooks";

interface Props {
    open: boolean;
    onClose: () => void;
    onSubmit: (data: TransferOwnershipRequest) => Promise<void>;
}

export function TransferOwnershipDialog({ open, onClose, onSubmit }: Props) {
    const [userIDToTransfer, setUserIDToTransfer] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const { users } = useUsers();
    const { user: currentOwner } = useAuth();

    const handleClose = () => {
        if (isLoading) return;
        setUserIDToTransfer("");
        onClose();
    };

    const handleSubmit = async () => {
        if (!userIDToTransfer) return;
        setIsLoading(true);
        try {
            await onSubmit({
                from_id: currentOwner?.id ?? "",
                to_id: userIDToTransfer,
            });
            setUserIDToTransfer("");
            onClose();
        } finally {
            setIsLoading(false);
        }
    };

    const isValid = userIDToTransfer !== "";

    return (
        <Dialog.Root
            open={open}
            onOpenChange={({ open }) => !open && handleClose()}
        >
            <Dialog.Positioner>
                <Dialog.Backdrop />
                <Dialog.Content borderRadius="2xl" p={2} maxW="md" w="full">
                    <Dialog.Header>
                        <Dialog.Title fontSize="lg" fontWeight="semibold">
                            Transferir propriedade do aplicativo
                        </Dialog.Title>
                    </Dialog.Header>

                    <Dialog.Body pt={4}>
                        <Stack gap={5}>
                            <Box
                                bg="orange.50"
                                border="1px solid"
                                borderColor="orange.200"
                                borderRadius="lg"
                                px={4}
                                py={3}
                            >
                                <Text fontSize="sm" color="orange.800" fontWeight="medium">
                                    Esta ação é irreversível!
                                </Text>
                                <Text fontSize="sm" color="orange.700" mt={0.5}>
                                    Ao transferir a propriedade, você perderá o acesso de proprietário
                                    e não poderá desfazer esta operação.
                                </Text>
                            </Box>

                            <Field.Root>
                                <Field.Label fontWeight="medium" color="gray.700">
                                    Novo proprietário
                                </Field.Label>
                                <NativeSelect.Root>
                                    <NativeSelect.Field
                                        value={userIDToTransfer}
                                        onChange={(e) => setUserIDToTransfer(e.target.value)}
                                    >
                                        <option value="" disabled>
                                            Selecione um usuário...
                                        </option>
                                        {users.map((u) => (
                                            <option key={u.id} value={u.id}>
                                                {u.email}
                                            </option>
                                        ))}
                                    </NativeSelect.Field>
                                    <NativeSelect.Indicator />
                                </NativeSelect.Root>
                                <Field.HelperText fontSize="xs" color="gray.500">
                                    Somente usuários registrados são listados.
                                </Field.HelperText>
                            </Field.Root>
                        </Stack>
                    </Dialog.Body>

                    <Dialog.Footer gap={3} pt={2}>
                        <Button
                            variant="ghost"
                            color="gray.600"
                            _hover={{ bg: "gray.100", color: "gray.800" }}
                            onClick={handleClose}
                            disabled={isLoading}
                            flex={1}
                        >
                            Cancelar
                        </Button>
                        <Button
                            bg="pasture.500"
                            color="white"
                            _hover={{ bg: "pasture.600" }}
                            onClick={handleSubmit}
                            loading={isLoading}
                            disabled={!isValid}
                            flex={1}
                        >
                            Confirmar transferência
                        </Button>
                    </Dialog.Footer>

                    <Dialog.CloseTrigger disabled={isLoading} />
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root>
    );
}
