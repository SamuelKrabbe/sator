import {
    Box,
    Button,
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
import { FormField, useFieldErrors, useFocusFirstInvalid } from "@/components/common";
import { isEmail } from "@/utils/formRules";
import { AuthCard } from "./AuthCard";

declare const __APP_NAME__: string

export function SignIn() {
    const navigate = useNavigate();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const { setUser } = useAuth();
    const { t } = useLanguage();
    const trimmed = email.trim();
    const { errorFor, touch, validate } = useFieldErrors({
        email: trimmed === "" ? t('common.requiredError') : isEmail(trimmed) ? null : t('common.emailError'),
        password: password === "" ? t('common.requiredError') : null,
    });
    const { containerRef, focusFirstInvalid } = useFocusFirstInvalid();

    async function handleSubmit(e: React.SyntheticEvent) {
        e.preventDefault();
        if (loading) return;
        if (!validate()) {
            focusFirstInvalid();
            return;
        }
        setLoading(true);
        try {
            const user = await login({ email: trimmed, password });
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
            <form ref={containerRef} noValidate onSubmit={handleSubmit}>
                <VStack gap={4} align="stretch">
                    <FormField label={t('signIn.emailLabel')} errorText={errorFor("email")} required>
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
                                onBlur={() => touch("email")}
                                autoComplete="username"
                                pl={8}
                                textStyle="body"
                            />
                        </Box>
                    </FormField>

                    <FormField label={t('signIn.passwordLabel')} errorText={errorFor("password")} required>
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
                                onBlur={() => touch("password")}
                                autoComplete="current-password"
                                pl={8}
                                textStyle="body"
                            />
                        </Box>
                    </FormField>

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
                        minH={{ base: 12, md: "auto" }}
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
