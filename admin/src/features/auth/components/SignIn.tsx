import {
    Box,
    Button,
    Field,
    Flex,
    Input,
    Text,
    VStack,
} from "@chakra-ui/react";
import { MdVerifiedUser, MdLock, MdMailOutline } from "react-icons/md";
import { useState } from "react";
import { useNavigate, Link as RouterLink } from "react-router-dom";
import { toaster, PasswordInput } from "@/components/ui";
import { login, useAuth } from "@/features/auth";
import { useLanguage } from "@/i18n";
import { AuthCard } from "./AuthCard";

declare const __APP_NAME__: string

export function SignIn() {
    const navigate = useNavigate();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const { setUser } = useAuth();
    const { t } = useLanguage();

    async function handleSubmit(e: React.SyntheticEvent) {
        e.preventDefault();
        setLoading(true);
        try {
            const user = await login({ email, password });
            setUser(user);

            toaster.create({
                type: "success",
                title: t('signIn.welcomeToast', { appName: __APP_NAME__ }),
                description: t('signIn.welcomeDescription'),
                duration: 3000,
                closable: true,
            });

            navigate("/partners");
        } catch (err) {
            console.log(err);
            toaster.create({
                type: "error",
                title: t('signIn.failedTitle'),
                description: t('signIn.failedDescription'),
                duration: 4000,
                closable: true,
            });
        } finally {
            setLoading(false);
        }
    }

    return (
        <AuthCard icon={MdVerifiedUser} title={__APP_NAME__} subtitle={t('signIn.subtitle')}>
            <form onSubmit={handleSubmit}>
                <VStack gap={4} align="stretch">
                    <Field.Root required>
                        <Field.Label textStyle="label" color="text" mb={1}>
                            {t('signIn.emailLabel')}
                        </Field.Label>
                        <Box position="relative" w="full">
                            <Box
                                position="absolute"
                                left={3}
                                top="50%"
                                transform="translateY(-50%)"
                                color="muted"
                                pointerEvents="none"
                                zIndex={1}
                            >
                                <MdMailOutline size={16} />
                            </Box>
                            <Input
                                type="email"
                                placeholder={t('signIn.emailPlaceholder')}
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                pl={8}
                                textStyle="body"
                                borderColor="border"
                                _focus={{
                                    borderColor: "primary",
                                    boxShadow: "0 0 0 1px var(--chakra-colors-primary)",
                                }}
                            />
                        </Box>
                    </Field.Root>

                    <Field.Root required>
                        <Flex justify="space-between" align="center" mb={1}>
                            <Field.Label textStyle="label" color="text" mb={0}>
                                {t('signIn.passwordLabel')}
                            </Field.Label>
                        </Flex>
                        <Box position="relative" w="full">
                            <Box
                                position="absolute"
                                left={3}
                                top="50%"
                                transform="translateY(-50%)"
                                color="muted"
                                pointerEvents="none"
                                zIndex={1}
                            >
                                <MdLock size={16} />
                            </Box>
                            <PasswordInput
                                placeholder={t('signIn.passwordPlaceholder')}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                pl={8}
                                textStyle="body"
                                borderColor="border"
                                _focus={{
                                    borderColor: "primary",
                                    boxShadow: "0 0 0 1px var(--chakra-colors-primary)",
                                }}
                            />
                        </Box>
                    </Field.Root>

                    <Text
                        asChild
                        textStyle="bodySm"
                        color="muted"
                        alignSelf="flex-end"
                        _hover={{ color: "text" }}
                    >
                        <RouterLink to="/forgot-password">
                            {t('signIn.forgotPasswordLink')}
                        </RouterLink>
                    </Text>

                    <Button
                        type="submit"
                        bg="primary"
                        color="onPrimary"
                        size="md"
                        w="full"
                        mt={1}
                        loading={loading}
                        loadingText={t('signIn.submittingButton')}
                        _hover={{ bg: "primary.hover" }}
                        _active={{ bg: "primary.active" }}
                        textStyle="label"
                        borderRadius="control"
                    >
                        {t('signIn.submitButton')}
                    </Button>
                </VStack>
            </form>
        </AuthCard>
    );
}
