import {
    Dialog,
    Button,
    Input,
    Stack,
    Field,
    Text,
} from "@chakra-ui/react";
import { useState } from "react";
import type { UserResponse } from "@/features/users";
import { useLanguage } from "@/i18n";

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
    const { t } = useLanguage();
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
                        <Dialog.Title>{isEdit ? t('usersDialog.editTitle') : t('usersDialog.inviteTitle')}</Dialog.Title>
                    </Dialog.Header>
                    <Dialog.Body>
                        <Stack gap={4}>
                            {isEdit ? (
                                <Text fontSize="sm" color="muted">
                                    {t('usersDialog.editingDescription', { name: user?.name ?? user?.email ?? "" })}
                                </Text>
                            ) : (
                                <Field.Root>
                                    <Field.Label>{t('usersDialog.emailLabel')}</Field.Label>
                                    <Input
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder={t('usersDialog.emailPlaceholder')}
                                        type="email"
                                    />
                                </Field.Root>
                            )}
                        </Stack>
                    </Dialog.Body>
                    <Dialog.Footer gap={3}>
                        <Button
                            variant="ghost"
                            color="muted"
                            _hover={{ bg: "border", color: "text" }}
                            onClick={onClose}
                            disabled={isLoading}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            bg="primary"
                            color={{ _light: "white", _dark: "gray.900" }}
                            _hover={{ bg: "primaryHover" }}
                            onClick={handleSubmit}
                            loading={isLoading}
                        >
                            {isEdit ? t('usersDialog.saveButton') : t('usersDialog.sendInviteButton')}
                        </Button>
                    </Dialog.Footer>
                    <Dialog.CloseTrigger />
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root>
    );
}
