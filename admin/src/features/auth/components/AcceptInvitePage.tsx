import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
    Box,
    Flex,
    Text,
    Button,
    Input,
    Stack,
    Field,
} from "@chakra-ui/react";
import { acceptInvite } from "@/features/auth/api";

export function AcceptInvitePage() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const token = searchParams.get("token") ?? "";

    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    useEffect(() => {
        if (!token) setError("Link de convite inválido ou expirado.");
    }, [token]);

    const handleSubmit = async () => {
        setError(null);
        if (password.length < 8) {
            setError("A senha deve ter pelo menos 8 caracteres.");
            return;
        }
        if (password !== confirm) {
            setError("As senhas não coincidem.");
            return;
        }

        setIsLoading(true);
        try {
            await acceptInvite(token, password);
            setSuccess(true);
            setTimeout(() => navigate("/sign-in"), 2500);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Erro ao aceitar convite.");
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
                            Definir senha
                        </Text>
                        <Text fontSize="sm" color="muted">
                            Crie uma senha para acessar o sistema.
                        </Text>
                    </Stack>

                    {success ? (
                        <Box
                            bg="pasture.50" border="1px solid" borderColor="pasture.200"
                            borderRadius="lg" px={4} py={3}
                        >
                            <Text fontSize="sm" color="pasture.700" fontWeight="500">
                                Senha definida! Redirecionando para o login...
                            </Text>
                        </Box>
                    ) : (
                        <>
                            <Stack gap={4}>
                                <Field.Root>
                                    <Field.Label>Nova senha</Field.Label>
                                    <Input
                                        type="password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="Mínimo 8 caracteres"
                                        disabled={!token || isLoading}
                                    />
                                </Field.Root>
                                <Field.Root>
                                    <Field.Label>Confirmar senha</Field.Label>
                                    <Input
                                        type="password"
                                        value={confirm}
                                        onChange={(e) => setConfirm(e.target.value)}
                                        placeholder="Repita a senha"
                                        disabled={!token || isLoading}
                                        onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                                    />
                                </Field.Root>
                            </Stack>

                            {error && (
                                <Box
                                    bg="red.50" border="1px solid" borderColor="red.200"
                                    borderRadius="lg" px={4} py={3}
                                >
                                    <Text fontSize="sm" color="red.600">{error}</Text>
                                </Box>
                            )}

                            <Button
                                bg="pasture.500" color="white"
                                _hover={{ bg: "pasture.600" }}
                                onClick={handleSubmit}
                                loading={isLoading}
                                disabled={!token}
                                w="full"
                            >
                                Confirmar senha
                            </Button>
                        </>
                    )}
                </Stack>
            </Box>
        </Flex>
    );
}
