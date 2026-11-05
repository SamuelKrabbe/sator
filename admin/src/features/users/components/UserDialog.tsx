import { Input, Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { FormDialog, FormField, useFieldErrors } from "@/components/common";
import type { UserResponse } from "@/features/users";
import { useLanguage } from "@/i18n";
import { isEmail } from "@/utils/formRules";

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

    const trimmed = email.trim();
    const { errorFor, touch, reset, validate } = useFieldErrors({
        email: isEdit ? null : trimmed === "" ? t('common.requiredError') : isEmail(trimmed) ? null : t('common.emailError'),
    });

    useEffect(() => {
        if (!open) return;
        setEmail("");
        reset();
    }, [open, reset]);

    const handleSubmit = async () => {
        if (!validate()) return false;
        setIsLoading(true);
        try {
            await onSubmit({ email: trimmed });
            onClose();
        } catch {
            // A tabela já mostrou o toast; o diálogo fica aberto para o que foi digitado sobreviver.
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <FormDialog
            open={open}
            onClose={onClose}
            title={isEdit ? t('usersDialog.editTitle') : t('usersDialog.inviteTitle')}
            confirmLabel={isEdit ? t('usersDialog.saveButton') : t('usersDialog.sendInviteButton')}
            onSubmit={handleSubmit}
            isSubmitting={isLoading}
            fullScreenBelowMd={false}
        >
            {isEdit ? (
                <Text textStyle="body" color="muted">
                    {t('usersDialog.editingDescription', { name: user?.name ?? user?.email ?? "" })}
                </Text>
            ) : (
                <FormField label={t('usersDialog.emailLabel')} errorText={errorFor("email")} required>
                    <Input
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        onBlur={() => touch("email")}
                        placeholder={t('usersDialog.emailPlaceholder')}
                        type="email"
                        autoComplete="off"
                    />
                </FormField>
            )}
        </FormDialog>
    );
}
