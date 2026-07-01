import {
    Dialog,
    Button,
    Input,
    Stack,
    Field,
    Text,
} from "@chakra-ui/react";
import { useState } from "react";
import type { UserResponse } from "@/features/users/types";

interface InviteUserData {
    email: string;
}

interface Props {
    open: boolean;
    onClose: () => void;
    onSubmit: (data: InviteUserData) => Promise<void>;
    user?: UserResponse | null;
}

export function UserDialog({ open, onClose, onSubmit, user }: Props) {
    const isEdit = !!user;
    const [email, setEmail] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async () => {
        setIsLoading(true);
        try {
            await onSubmit({ email });
            onClose();
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                <Dialog.Backdrop />
                <Dialog.Content borderRadius="2xl" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto">
                    <Dialog.Header>
                        <Dialog.Title>{isEdit ? "Editar perfil" : "Convidar usuário"}</Dialog.Title>
                    </Dialog.Header>
                    <Dialog.Body>
                        <Stack gap={4}>
                            {isEdit ? (
                                <Text fontSize="sm" color="muted">
                                    Alterando o perfil de <strong>{user?.name ?? user?.email}</strong>.
                                </Text>
                            ) : (
                                <Field.Root>
                                    <Field.Label>E-mail</Field.Label>
                                    <Input
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="email@exemplo.com"
                                        type="email"
                                    />
                                </Field.Root>
                            )}
                        </Stack>
                    </Dialog.Body>
                    <Dialog.Footer gap={3}>
                        <Button
                            variant="ghost"
                            color="gray.600"
                            _hover={{ bg: "gray.100", color: "gray.800" }}
                            onClick={onClose}
                            disabled={isLoading}
                        >
                            Cancelar
                        </Button>
                        <Button
                            bg="pasture.500"
                            color="white"
                            _hover={{ bg: "pasture.600" }}
                            onClick={handleSubmit}
                            loading={isLoading}
                        >
                            {isEdit ? "Salvar" : "Enviar convite"}
                        </Button>
                    </Dialog.Footer>
                    <Dialog.CloseTrigger />
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root>
    );
}
