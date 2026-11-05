import {
    Box,
    Text,
    Button,
    Stack,
} from "@chakra-ui/react";
import { MdLockReset } from "react-icons/md";
import { useState, useEffect, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { resetPassword } from "@/features/auth";
import { useLanguage } from "@/i18n";
import { PasswordInput } from "@/components/ui";
import { FormField, useFieldErrors, useFocusFirstInvalid } from "@/components/common";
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
    const { errorFor, touch, validate } = useFieldErrors({
        password: password === "" ? t('common.requiredError') : password.length < 8 ? t('resetPassword.passwordTooShort') : null,
        confirm: confirm === "" ? t('common.requiredError') : confirm !== password ? t('resetPassword.passwordMismatch') : null,
    });
    const { containerRef, focusFirstInvalid } = useFocusFirstInvalid();

    useEffect(() => {
        if (!token) setError(t('resetPassword.invalidLink'));
    }, [token, t]);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (!token || isLoading) return;
        if (!validate()) {
            focusFirstInvalid();
            return;
        }
        setError(null);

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
                    <form ref={containerRef} noValidate onSubmit={handleSubmit}>
                        <Stack gap={6}>
                            <Stack gap={4}>
                                {/* A regra de 8 caracteres é texto de apoio, então continua visível depois que a digitação começa. */}
                                <FormField
                                    label={t('resetPassword.newPasswordLabel')}
                                    helpText={t('resetPassword.newPasswordPlaceholder')}
                                    errorText={errorFor("password")}
                                    required
                                >
                                    <PasswordInput
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        onBlur={() => touch("password")}
                                        autoComplete="new-password"
                                        disabled={!token || isLoading}
                                    />
                                </FormField>
                                <FormField label={t('resetPassword.confirmPasswordLabel')} errorText={errorFor("confirm")} required>
                                    <PasswordInput
                                        value={confirm}
                                        onChange={(e) => setConfirm(e.target.value)}
                                        onBlur={() => touch("confirm")}
                                        autoComplete="new-password"
                                        placeholder={t('resetPassword.confirmPasswordPlaceholder')}
                                        disabled={!token || isLoading}
                                    />
                                </FormField>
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
                                type="submit"
                                loading={isLoading}
                                disabled={!token}
                                w="full"
                                minH={{ base: 12, md: "auto" }}
                            >
                                {t('resetPassword.confirmButton')}
                            </Button>
                        </Stack>
                    </form>
                )}
            </Stack>
        </AuthCard>
    );
}
