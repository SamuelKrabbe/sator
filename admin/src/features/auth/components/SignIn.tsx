import {
    Box,
    Button,
    Field,
    Flex,
    Heading,
    Input,
    Separator,
    Text,
    VStack,
} from "@chakra-ui/react";
import { MdOutlineAdminPanelSettings, MdLock, MdMailOutline } from "react-icons/md";
import { useState } from "react";
import { useNavigate, Link as RouterLink } from "react-router-dom";
import { toaster } from "@/components/ui";
import { login, useAuth } from "@/features/auth";
import { useLanguage } from "@/i18n";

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
        <Flex minH="100vh" bg="bg" align="center" justify="center" px={4}>
            {/* Subtle background pattern */}
            <Box
                position="fixed"
                inset={0}
                zIndex={0}
                bgGradient="to-br"
                gradientFrom={{ _light: "pasture.50", _dark: "pasture.900" }}
                gradientTo="bg"
                opacity={0.6}
                pointerEvents="none"
            />

            <Box
                position="relative"
                zIndex={1}
                w="full"
                maxW="400px"
                bg="surface"
                borderRadius="2xl"
                border="1px solid"
                borderColor="border"
                boxShadow={{ _light: "0 8px 40px -8px rgba(0,0,0,0.12)", _dark: "0 8px 40px -8px rgba(0,0,0,0.5)" }}
                overflow="hidden"
            >
                {/* Top accent bar */}
                <Box h="4px" bg={{ _light: "pasture.600", _dark: "pasture.400" }} />

                <VStack gap={8} p={8} align="stretch">
                    {/* Logo */}
                    <VStack gap={3} align="center">
                        <Flex
                            align="center"
                            justify="center"
                            w={12}
                            h={12}
                            borderRadius="xl"
                            bg={{ _light: "pasture.600", _dark: "pasture.400" }}
                            color={{ _light: "white", _dark: "gray.900" }}
                        >
                            <MdOutlineAdminPanelSettings size={24} />
                        </Flex>
                        <VStack gap={0.5} align="center">
                            <Heading
                                fontSize="xl"
                                fontWeight="700"
                                color="text"
                                letterSpacing="-0.02em"
                            >
                                {__APP_NAME__}
                            </Heading>
                            <Text fontSize="sm" color="muted">
                                {t('signIn.subtitle')}
                            </Text>
                        </VStack>
                    </VStack>

                    <Separator />

                    {/* Form */}
                    <form onSubmit={handleSubmit}>
                        <VStack gap={5} align="stretch">
                            <Field.Root required>
                                <Field.Label
                                    fontSize="sm"
                                    fontWeight="500"
                                    color="text"
                                    mb={1.5}
                                >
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
                                        pl={9}
                                        fontSize="sm"
                                        borderColor="border"
                                        _focus={{
                                            borderColor: { _light: "pasture.500", _dark: "pasture.400" },
                                            boxShadow: { _light: "0 0 0 1px var(--chakra-colors-pasture-500)", _dark: "0 0 0 1px var(--chakra-colors-pasture-400)" },
                                        }}
                                    />
                                </Box>
                            </Field.Root>

                            <Field.Root required>
                                <Flex justify="space-between" align="center" mb={1.5}>
                                    <Field.Label fontSize="sm" fontWeight="500" color="text" mb={0}>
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
                                    <Input
                                        type="password"
                                        placeholder={t('signIn.passwordPlaceholder')}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        pl={9}
                                        fontSize="sm"
                                        borderColor="border"
                                        _focus={{
                                            borderColor: { _light: "pasture.500", _dark: "pasture.400" },
                                            boxShadow: { _light: "0 0 0 1px var(--chakra-colors-pasture-500)", _dark: "0 0 0 1px var(--chakra-colors-pasture-400)" },
                                        }}
                                    />
                                </Box>
                            </Field.Root>

                            <Text
                                asChild
                                fontSize="xs"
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
                                bg={{ _light: "pasture.600", _dark: "pasture.400" }}
                                color={{ _light: "white", _dark: "gray.900" }}
                                size="md"
                                w="full"
                                mt={1}
                                loading={loading}
                                loadingText={t('signIn.submittingButton')}
                                _hover={{ bg: { _light: "pasture.700", _dark: "pasture.300" } }}
                                _active={{ bg: { _light: "pasture.800", _dark: "pasture.500" } }}
                                fontWeight="600"
                                fontSize="sm"
                                borderRadius="lg"
                            >
                                {t('signIn.submitButton')}
                            </Button>
                        </VStack>
                    </form>
                </VStack>
            </Box>
        </Flex>
    );
}
