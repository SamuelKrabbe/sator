import {
    Box,
    Text,
    Button,
    Input,
    Stack,
} from "@chakra-ui/react";
import { MdMailOutline } from "react-icons/md";
import { useState, type FormEvent } from "react";
import { Link as RouterLink } from "react-router-dom";
import { forgotPassword } from "@/features/auth";
import { useLanguage } from "@/i18n";
import { FormField, useFieldErrors, useFocusFirstInvalid } from "@/components/common";
import { isEmail } from "@/utils/formRules";
import { AuthCard } from "./AuthCard";

export function ForgotPasswordPage() {
    const { t } = useLanguage();

    const [email, setEmail] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    const trimmed = email.trim();
    const { errorFor, touch, validate } = useFieldErrors({
        email: trimmed === "" ? t('common.requiredError') : isEmail(trimmed) ? null : t('common.emailError'),
    });
    const { containerRef, focusFirstInvalid } = useFocusFirstInvalid();

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (isLoading) return;
        if (!validate()) {
            focusFirstInvalid();
            return;
        }
        setError(null);
        setIsLoading(true);
        try {
            await forgotPassword(trimmed);
            setSuccess(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : t('forgotPassword.genericError'));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthCard
            icon={MdMailOutline}
            title={t('forgotPassword.title')}
            subtitle={t('forgotPassword.subtitle')}
            footer={
                <Text
                    asChild
                    textStyle="bodySm"
                    color="muted"
                    textAlign="center"
                    _hover={{ color: "text" }}
                >
                    <RouterLink to="/sign-in">
                        {t('forgotPassword.backToSignIn')}
                    </RouterLink>
                </Text>
            }
        >
            <Stack gap={6}>
                {success ? (
                    <Box
                        bg="primaryContainer" border="1px solid" borderColor="outline"
                        borderRadius="control" px={4} py={3}
                    >
                        <Text textStyle="body" color="onPrimaryContainer" fontWeight="label">
                            {t('forgotPassword.successMessage')}
                        </Text>
                    </Box>
                ) : (
                    <form ref={containerRef} noValidate onSubmit={handleSubmit}>
                        <Stack gap={6}>
                            <FormField label={t('forgotPassword.emailLabel')} errorText={errorFor("email")} required>
                                <Input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    onBlur={() => touch("email")}
                                    autoComplete="email"
                                    placeholder={t('forgotPassword.emailPlaceholder')}
                                    disabled={isLoading}
                                />
                            </FormField>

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
                                loadingText={t('forgotPassword.submittingButton')}
                                w="full"
                                minH={{ base: 12, md: "auto" }}
                            >
                                {t('forgotPassword.submitButton')}
                            </Button>
                        </Stack>
                    </form>
                )}
            </Stack>
        </AuthCard>
    );
}
