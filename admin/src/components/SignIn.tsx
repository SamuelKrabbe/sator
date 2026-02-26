import {
    Box,
    Button,
    Field,
    Flex,
    Heading,
    Input,
    Link,
    Separator,
    Text,
    VStack,
} from "@chakra-ui/react";
import { MdOutlineAdminPanelSettings, MdLock, MdMailOutline } from "react-icons/md";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { login, getMe } from "@/api/auth";
import { useAuth } from "@/contexts/auth";
import { toaster } from "@/components/ui/toaster";

export default function SignIn() {
    const navigate = useNavigate();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const { setUser } = useAuth();

    async function handleSubmit(e: React.SyntheticEvent) {
        e.preventDefault();
        setLoading(true);
        try {
            const { auth_token } = await login({ email, password });
            localStorage.setItem("auth_token", auth_token);
            const me = await getMe();
            setUser(me);
            navigate("/");
        } catch (err) {
            console.log(err);
            toaster.create({
                type: "error",
                title: "Falha ao entrar",
                description: "E-mail ou senha incorretos.",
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
                gradientFrom="pasture.50"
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
                boxShadow="0 8px 40px -8px rgba(0,0,0,0.12)"
                overflow="hidden"
            >
                {/* Top accent bar */}
                <Box h="4px" bg="pasture.600" />

                <VStack gap={8} p={8} align="stretch">
                    {/* Logo */}
                    <VStack gap={3} align="center">
                        <Flex
                            align="center"
                            justify="center"
                            w={12}
                            h={12}
                            borderRadius="xl"
                            bg="pasture.600"
                            color="white"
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
                                Calculadora SPV
                            </Heading>
                            <Text fontSize="sm" color="muted">
                                Entre na sua conta para continuar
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
                                    E-mail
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
                                        placeholder="seu@email.com"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        pl={9}
                                        fontSize="sm"
                                        borderColor="border"
                                        _focus={{ borderColor: "pasture.500", boxShadow: "0 0 0 1px var(--chakra-colors-pasture-500)" }}
                                    />
                                </Box>
                            </Field.Root>

                            <Field.Root required>
                                <Flex justify="space-between" align="center" mb={1.5}>
                                    <Field.Label fontSize="sm" fontWeight="500" color="text" mb={0}>
                                        Senha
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
                                        placeholder="••••••••"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        pl={9}
                                        fontSize="sm"
                                        borderColor="border"
                                        _focus={{ borderColor: "pasture.500", boxShadow: "0 0 0 1px var(--chakra-colors-pasture-500)" }}
                                    />
                                </Box>
                            </Field.Root>

                            <Button
                                type="submit"
                                bg="pasture.600"
                                color="white"
                                size="md"
                                w="full"
                                mt={1}
                                loading={loading}
                                loadingText="Entrando..."
                                _hover={{ bg: "pasture.700" }}
                                _active={{ bg: "pasture.800" }}
                                fontWeight="600"
                                fontSize="sm"
                                borderRadius="lg"
                            >
                                Entrar
                            </Button>
                        </VStack>
                    </form>

                    <Text fontSize="sm" color="muted" textAlign="center">
                        <Flex justify="center" gap={4} mt={-2}>
                            <Button
                                type="button"
                                variant="plain"
                                fontSize="xs"
                                color="muted"
                                fontWeight="500"
                                _hover={{ color: "pasture.700" }}
                            >
                                Esqueceu a senha?
                            </Button>
                            <Button
                                type="button"
                                variant="plain"
                                fontSize="xs"
                                color="pasture.600"
                                fontWeight="600"
                                _hover={{ color: "pasture.700" }}
                                onClick={() => navigate("/sign-up")}
                            >
                                Não tem conta? Registre-se
                            </Button>
                        </Flex>
                    </Text>
                </VStack>
            </Box>
        </Flex>
    );
}
