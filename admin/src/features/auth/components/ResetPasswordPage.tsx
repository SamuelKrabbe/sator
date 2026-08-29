import {
    Box,
    Text,
    Button,
    Stack,
    Field,
} from "@chakra-ui/react";
import { MdLockReset } from "react-icons/md";
import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { resetPassword } from "@/features/auth";
import { useLanguage } from "@/i18n";
import { PasswordInput } from "@/components/ui";
import { AuthCard } from "./AuthCard";

export function ResetPasswordPage() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const token = searchParams.get("token") ?? "";
    const { t } = useLanguage();

    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    useEffect(() => {
        if (!token) setError(t('resetPassword.invalidLink'));
    }, [token, t]);

    const handleSubmit = async () => {
        setError(null);
        if (password.length < 8) {
            setError(t('resetPassword.passwordTooShort'));
            return;
        }
        if (password !== confirm) {
            setError(t('resetPassword.passwordMismatch'));
            return;
        }

        setIsLoading(true);
        try {
            await resetPassword(token, password);
            setSuccess(true);
            setTimeout(() => navigate("/sign-in"), 2500);
        } catch (err) {
            setError(err instanceof Error ? err.message : t('resetPassword.genericError'));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthCard icon={MdLockReset} title={t('resetPassword.title')} subtitle={t('resetPassword.subtitle')}>
            <Stack gap={6}>
                {success ? (
                    <Box
                        bg="primaryContainer" border="1px solid" borderColor="outline"
                        borderRadius="control" px={4} py={3}
                    >
                        <Text textStyle="body" color="onPrimaryContainer" fontWeight="label">
                            {t('resetPassword.successMessage')}
                        </Text>
                    </Box>
                ) : (
                    <>
                        <Stack gap={4}>
                            <Field.Root>
                                <Field.Label textStyle="label">{t('resetPassword.newPasswordLabel')}</Field.Label>
                                <PasswordInput
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder={t('resetPassword.newPasswordPlaceholder')}
                                    disabled={!token || isLoading}
                                />
                            </Field.Root>
                            <Field.Root>
                                <Field.Label textStyle="label">{t('resetPassword.confirmPasswordLabel')}</Field.Label>
                                <PasswordInput
                                    value={confirm}
                                    onChange={(e) => setConfirm(e.target.value)}
                                    placeholder={t('resetPassword.confirmPasswordPlaceholder')}
                                    disabled={!token || isLoading}
                                    onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                                />
                            </Field.Root>
                        </Stack>

                        {error && (
                            <Box
                                bg="dangerContainer" border="1px solid" borderColor="danger"
                                borderRadius="control" px={4} py={3}
                            >
                                <Text textStyle="body" color="onDangerContainer">{error}</Text>
                            </Box>
                        )}

                        <Button
                            bg="primary" color="onPrimary"
                            _hover={{ bg: "primary.hover" }}
                            _active={{ bg: "primary.active" }}
                            textStyle="label"
                            borderRadius="control"
                            onClick={handleSubmit}
                            loading={isLoading}
                            disabled={!token}
                            w="full"
                        >
                            {t('resetPassword.confirmButton')}
                        </Button>
                    </>
                )}
            </Stack>
        </AuthCard>
    );
}
