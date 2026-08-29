import {
    Box,
    Text,
    Button,
    Input,
    Stack,
    Field,
} from "@chakra-ui/react";
import { MdMailOutline } from "react-icons/md";
import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { forgotPassword } from "@/features/auth";
import { useLanguage } from "@/i18n";
import { AuthCard } from "./AuthCard";

export function ForgotPasswordPage() {
    const { t } = useLanguage();

    const [email, setEmail] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    const handleSubmit = async () => {
        setError(null);
        setIsLoading(true);
        try {
            await forgotPassword(email);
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
                    <>
                        <Field.Root>
                            <Field.Label textStyle="label">{t('forgotPassword.emailLabel')}</Field.Label>
                            <Input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder={t('forgotPassword.emailPlaceholder')}
                                disabled={isLoading}
                                onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                            />
                        </Field.Root>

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
                            loadingText={t('forgotPassword.submittingButton')}
                            disabled={!email}
                            w="full"
                        >
                            {t('forgotPassword.submitButton')}
                        </Button>
                    </>
                )}
            </Stack>
        </AuthCard>
    );
}
