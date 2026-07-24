import {
    Box,
    Flex,
    Text,
    Button,
    Input,
    Stack,
    Field,
} from "@chakra-ui/react";
import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { resetPassword } from "@/features/auth";
import { useLanguage } from "@/i18n";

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
        <Flex minH="100vh" align="center" justify="center" bg="bg">
            <Box
                w="full" maxW="400px" mx={4}
                bg="surface" borderRadius="2xl"
                border="1px solid" borderColor="border"
                shadow="sm" p={8}
            >
                <Stack gap={6}>
                    <Stack gap={1}>
                        <Text fontSize="xl" fontWeight="700" color="text">
                            {t('resetPassword.title')}
                        </Text>
                        <Text fontSize="sm" color="muted">
                            {t('resetPassword.subtitle')}
                        </Text>
                    </Stack>

                    {success ? (
                        <Box
                            bg={{ _light: "pasture.50", _dark: "pasture.900" }} border="1px solid" borderColor={{ _light: "pasture.200", _dark: "pasture.700" }}
                            borderRadius="lg" px={4} py={3}
                        >
                            <Text fontSize="sm" color={{ _light: "pasture.700", _dark: "pasture.300" }} fontWeight="500">
                                {t('resetPassword.successMessage')}
                            </Text>
                        </Box>
                    ) : (
                        <>
                            <Stack gap={4}>
                                <Field.Root>
                                    <Field.Label>{t('resetPassword.newPasswordLabel')}</Field.Label>
                                    <Input
                                        type="password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder={t('resetPassword.newPasswordPlaceholder')}
                                        disabled={!token || isLoading}
                                    />
                                </Field.Root>
                                <Field.Root>
                                    <Field.Label>{t('resetPassword.confirmPasswordLabel')}</Field.Label>
                                    <Input
                                        type="password"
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
                                    bg={{ _light: "red.50", _dark: "red.900" }} border="1px solid" borderColor={{ _light: "red.200", _dark: "red.700" }}
                                    borderRadius="lg" px={4} py={3}
                                >
                                    <Text fontSize="sm" color={{ _light: "red.600", _dark: "red.300" }}>{error}</Text>
                                </Box>
                            )}

                            <Button
                                bg={{ _light: "pasture.500", _dark: "pasture.400" }} color={{ _light: "white", _dark: "gray.900" }}
                                _hover={{ bg: { _light: "pasture.600", _dark: "pasture.300" } }}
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
            </Box>
        </Flex>
    );
}
