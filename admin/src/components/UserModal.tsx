import {
    Dialog,
    Button,
    Input,
    Stack,
    Field,
    NativeSelect,
    Text,
} from "@chakra-ui/react";
import { useState, useEffect } from "react";
import type { UserResponse } from "@/types";

interface InviteUserData {
    email: string;
    role: string;
}

interface UpdateUserRoleData {
    role: string;
}

interface Props {
    open: boolean;
    onClose: () => void;
    onSubmit: (data: InviteUserData | UpdateUserRoleData) => Promise<void>;
    user?: UserResponse | null;
}

const ROLES = ["admin", "user"];
const ROLES_LABELS: Record<string, string> = {
    admin: "Administrador",
    user: "Gerente",
};

export function UserModal({ open, onClose, onSubmit, user }: Props) {
    const isEdit = !!user;
    const [email, setEmail] = useState("");
    const [role, setRole] = useState("user");
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        if (user) {
            setRole(user.role ?? "user");
        } else {
            setEmail("");
            setRole("user");
        }
    }, [user, open]);

    const handleSubmit = async () => {
        setIsLoading(true);
        try {
            if (isEdit) {
                await onSubmit({ role });
            } else {
                await onSubmit({ email, role });
            }
            onClose();
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Dialog.Positioner>
                <Dialog.Backdrop />
                <Dialog.Content borderRadius="2xl" p={2}>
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
                            <Field.Root>
                                <Field.Label>Perfil</Field.Label>
                                <NativeSelect.Root>
                                    <NativeSelect.Field
                                        value={role}
                                        onChange={(e) => setRole(e.target.value)}
                                    >
                                        {ROLES.map((r) => (
                                            <option key={r} value={r}>
                                                {ROLES_LABELS[r]}
                                            </option>
                                        ))}
                                    </NativeSelect.Field>
                                    <NativeSelect.Indicator />
                                </NativeSelect.Root>
                            </Field.Root>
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
