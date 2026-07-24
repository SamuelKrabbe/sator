import {
    Box,
    Flex,
    Text,
    Button,
    Input,
    Stack,
    Field,
} from "@chakra-ui/react";
import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { forgotPassword } from "@/features/auth";
import { useLanguage } from "@/i18n";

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
                            {t('forgotPassword.title')}
                        </Text>
                        <Text fontSize="sm" color="muted">
                            {t('forgotPassword.subtitle')}
                        </Text>
                    </Stack>

                    {success ? (
                        <Box
                            bg={{ _light: "pasture.50", _dark: "pasture.900" }} border="1px solid" borderColor={{ _light: "pasture.200", _dark: "pasture.700" }}
                            borderRadius="lg" px={4} py={3}
                        >
                            <Text fontSize="sm" color={{ _light: "pasture.700", _dark: "pasture.300" }} fontWeight="500">
                                {t('forgotPassword.successMessage')}
                            </Text>
                        </Box>
                    ) : (
                        <>
                            <Field.Root>
                                <Field.Label>{t('forgotPassword.emailLabel')}</Field.Label>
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
                                loadingText={t('forgotPassword.submittingButton')}
                                disabled={!email}
                                w="full"
                            >
                                {t('forgotPassword.submitButton')}
                            </Button>
                        </>
                    )}

                    <Text
                        asChild
                        fontSize="sm"
                        color="muted"
                        textAlign="center"
                        _hover={{ color: "text" }}
                    >
                        <RouterLink to="/sign-in">
                            {t('forgotPassword.backToSignIn')}
                        </RouterLink>
                    </Text>
                </Stack>
            </Box>
        </Flex>
    );
}
