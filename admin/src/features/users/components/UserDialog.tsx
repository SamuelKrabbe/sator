import {
    CloseButton,
    Dialog,
    Button,
    Input,
    Stack,
    Text,
    Portal,
} from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { FormField } from "@/components/common";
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

    useEffect(() => {
        if (open) setEmail("");
    }, [open]);

    const handleSubmit = async () => {
        setIsLoading(true);
        try {
            await onSubmit({ email });
            onClose();
        } catch {
            // The table has already toasted; the dialog stays open so the input survives.
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Portal>
                <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                    <Dialog.Backdrop />
                    <Dialog.Content borderRadius="surface" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto">
                        <Dialog.Header>
                            <Dialog.Title>{isEdit ? t('usersDialog.editTitle') : t('usersDialog.inviteTitle')}</Dialog.Title>
                        </Dialog.Header>
                        <Dialog.Body>
                            <Stack gap={4}>
                                {isEdit ? (
                                    <Text textStyle="body" color="muted">
                                        {t('usersDialog.editingDescription', { name: user?.name ?? user?.email ?? "" })}
                                    </Text>
                                ) : (
                                    <FormField label={t('usersDialog.emailLabel')}>
                                        <Input
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            placeholder={t('usersDialog.emailPlaceholder')}
                                            type="email"
                                        />
                                    </FormField>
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
                                color="onPrimary"
                                _hover={{ bg: "primaryHover" }}
                                onClick={handleSubmit}
                                loading={isLoading}
                            >
                                {isEdit ? t('usersDialog.saveButton') : t('usersDialog.sendInviteButton')}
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
