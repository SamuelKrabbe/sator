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
import { useNavigate } from "react-router-dom";
import { toaster } from "@/components/ui";
// import { register } from "@/features/auth";

export function SignUp() {
    const navigate = useNavigate();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [loading, setLoading] = useState(false);

    const passwordMismatch = confirm.length > 0 && password !== confirm;

    async function handleSubmit(e: React.SyntheticEvent) {
        e.preventDefault();
        setLoading(true);
        try {
            // await register({ email, password, role: "" });
            navigate("/sign-in");
        } catch (err) {
            console.log(err)
            toaster.create({
                type: "error",
                title: "Falha ao se registrar",
                description: "E-mail ou senha incorretos.",
                duration: 4000,
                closable: true,
            });
        } finally {
            setLoading(false);
        }
    }

    return (
        <Flex minH="100vh" bg="bg" align="center" justify="center" px={4} py={8}>
            {/* Subtle background */}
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
                                Criar conta
                            </Heading>
                            <Text fontSize="sm" color="muted">
                                Preencha os dados para se registrar
                            </Text>
                        </VStack>
                    </VStack>

                    <Separator />

                    {/* Form */}
                    <form onSubmit={handleSubmit}>
                        <VStack gap={5} align="stretch">
                            <Field.Root required>
                                <Field.Label fontSize="sm" fontWeight="500" color="text" mb={1.5}>
                                    E-mail
                                </Field.Label>
                                <Box position="relative" w="full" >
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
                                        _focus={{
                                            borderColor: { _light: "pasture.500", _dark: "pasture.400" },
                                            boxShadow: { _light: "0 0 0 1px var(--chakra-colors-pasture-500)", _dark: "0 0 0 1px var(--chakra-colors-pasture-400)" },
                                        }}
                                    />
                                </Box>
                            </Field.Root>

                            <Field.Root required>
                                <Field.Label fontSize="sm" fontWeight="500" color="text" mb={1.5}>
                                    Senha
                                </Field.Label>
                                <Box position="relative" w="full" >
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
                                        _focus={{
                                            borderColor: { _light: "pasture.500", _dark: "pasture.400" },
                                            boxShadow: { _light: "0 0 0 1px var(--chakra-colors-pasture-500)", _dark: "0 0 0 1px var(--chakra-colors-pasture-400)" },
                                        }}
                                    />
                                </Box>
                            </Field.Root>

                            <Field.Root required invalid={passwordMismatch}>
                                <Field.Label fontSize="sm" fontWeight="500" color="text" mb={1.5}>
                                    Confirmar senha
                                </Field.Label>
                                <Box position="relative" w="full" >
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
                                        value={confirm}
                                        onChange={(e) => setConfirm(e.target.value)}
                                        pl={9}
                                        fontSize="sm"
                                        borderColor={passwordMismatch ? "red.400" : "border"}
                                        _focus={{
                                            borderColor: passwordMismatch ? "red.400" : { _light: "pasture.500", _dark: "pasture.400" },
                                            boxShadow: passwordMismatch
                                                ? "0 0 0 1px var(--chakra-colors-red-400)"
                                                : { _light: "0 0 0 1px var(--chakra-colors-pasture-500)", _dark: "0 0 0 1px var(--chakra-colors-pasture-400)" },
                                        }}
                                    />
                                </Box>
                                {passwordMismatch && (
                                    <Field.ErrorText fontSize="xs">
                                        As senhas não coincidem
                                    </Field.ErrorText>
                                )}
                            </Field.Root>

                            <Button
                                type="submit"
                                bg={{ _light: "pasture.600", _dark: "pasture.400" }}
                                color={{ _light: "white", _dark: "gray.900" }}
                                size="md"
                                w="full"
                                mt={1}
                                loading={loading}
                                loadingText="Criando conta..."
                                disabled={passwordMismatch}
                                _hover={{ bg: { _light: "pasture.700", _dark: "pasture.300" } }}
                                _active={{ bg: { _light: "pasture.800", _dark: "pasture.500" } }}
                                fontWeight="600"
                                fontSize="sm"
                                borderRadius="lg"
                            >
                                Criar conta
                            </Button>
                        </VStack>
                    </form>

                    {/* Sign in link */}
                    <Text fontSize="sm" color="muted" textAlign="center">
                        <Button
                            type="button"
                            variant="plain"
                            fontSize="xs"
                            color={{ _light: "pasture.600", _dark: "pasture.400" }}
                            fontWeight="600"
                            _hover={{ color: { _light: "pasture.700", _dark: "pasture.300" } }}
                            onClick={() => navigate("/sign-in")}
                        >
                            Já tem uma conta?
                        </Button>
                    </Text>
                </VStack>
            </Box>
        </Flex>
    );
}
