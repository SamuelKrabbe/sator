import { useState } from "react";
import {
    Box,
    Flex,
    Text,
    Button,
    Input,
    Stack,
    Field,
    Separator,
} from "@chakra-ui/react";
import { updateUser } from "@/api/users";
import { useAuth } from "@/contexts/auth";

export default function ProfilePage() {
    const { user, refetchUser } = useAuth();

    const [name, setName] = useState(user?.name ?? "");
    const [nameLoading, setNameLoading] = useState(false);
    const [nameSuccess, setNameSuccess] = useState(false);
    const [nameError, setNameError] = useState<string | null>(null);

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [pwLoading, setPwLoading] = useState(false);
    const [pwSuccess, setPwSuccess] = useState(false);
    const [pwError, setPwError] = useState<string | null>(null);

    const handleNameSave = async () => {
        setNameError(null);
        setNameSuccess(false);
        if (!name.trim()) {
            setNameError("O nome não pode estar vazio.");
            return;
        }
        setNameLoading(true);
        try {
            await updateUser(user!.id, { name: name.trim(), email: user!.email, password: "" });
            setNameSuccess(true);
            refetchUser?.();
            setTimeout(() => setNameSuccess(false), 3000);
        } catch (err) {
            setNameError(err instanceof Error ? err.message : "Erro ao atualizar nome.");
        } finally {
            setNameLoading(false);
        }
    };

    const handlePasswordSave = async () => {
        setPwError(null);
        setPwSuccess(false);
        if (!currentPassword) {
            setPwError("Informe sua senha atual.");
            return;
        }
        if (newPassword.length < 8) {
            setPwError("A nova senha deve ter pelo menos 8 caracteres.");
            return;
        }
        if (newPassword !== confirmPassword) {
            setPwError("As senhas não coincidem.");
            return;
        }
        setPwLoading(true);
        try {
            await updateUser(user!.id, { name: user?.name ?? "", email: user!.email, password: newPassword });
            setPwSuccess(true);
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            setTimeout(() => setPwSuccess(false), 3000);
        } catch (err) {
            setPwError(err instanceof Error ? err.message : "Erro ao atualizar senha.");
        } finally {
            setPwLoading(false);
        }
    };

    return (
        <Box flex="1" minH="100vh" bg="bg">
            <Box px={8} py={8} maxW="560px">
                <Stack gap={8}>
                    <Stack gap={1}>
                        <Text fontSize="xl" fontWeight="700" color="text">Meu perfil</Text>
                        <Text fontSize="sm" color="muted">{user?.email}</Text>
                    </Stack>

                    {/* Name section */}
                    <Box
                        bg="surface" borderRadius="2xl"
                        border="1px solid" borderColor="border"
                        shadow="sm" p={6}
                    >
                        <Stack gap={4}>
                            <Text fontWeight="600" color="text" fontSize="sm">Nome de exibição</Text>
                            <Field.Root>
                                <Input
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Seu nome"
                                    onKeyDown={(e) => e.key === "Enter" && handleNameSave()}
                                />
                            </Field.Root>

                            {nameError && (
                                <Box bg="red.50" border="1px solid" borderColor="red.200" borderRadius="lg" px={4} py={3}>
                                    <Text fontSize="sm" color="red.600">{nameError}</Text>
                                </Box>
                            )}
                            {nameSuccess && (
                                <Box bg="pasture.50" border="1px solid" borderColor="pasture.200" borderRadius="lg" px={4} py={3}>
                                    <Text fontSize="sm" color="pasture.700" fontWeight="500">Nome atualizado!</Text>
                                </Box>
                            )}

                            <Flex justify="flex-end">
                                <Button
                                    bg="pasture.500" color="white"
                                    _hover={{ bg: "pasture.600" }}
                                    size="sm" px={5} fontWeight="600"
                                    onClick={handleNameSave}
                                    loading={nameLoading}
                                >
                                    Salvar nome
                                </Button>
                            </Flex>
                        </Stack>
                    </Box>

                    <Separator />

                    {/* Password section */}
                    <Box
                        bg="surface" borderRadius="2xl"
                        border="1px solid" borderColor="border"
                        shadow="sm" p={6}
                    >
                        <Stack gap={4}>
                            <Text fontWeight="600" color="text" fontSize="sm">Alterar senha</Text>

                            <Field.Root>
                                <Field.Label>Senha atual</Field.Label>
                                <Input
                                    type="password"
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    placeholder="••••••••"
                                />
                            </Field.Root>
                            <Field.Root>
                                <Field.Label>Nova senha</Field.Label>
                                <Input
                                    type="password"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="Mínimo 8 caracteres"
                                />
                            </Field.Root>
                            <Field.Root>
                                <Field.Label>Confirmar nova senha</Field.Label>
                                <Input
                                    type="password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="Repita a nova senha"
                                    onKeyDown={(e) => e.key === "Enter" && handlePasswordSave()}
                                />
                            </Field.Root>

                            {pwError && (
                                <Box bg="red.50" border="1px solid" borderColor="red.200" borderRadius="lg" px={4} py={3}>
                                    <Text fontSize="sm" color="red.600">{pwError}</Text>
                                </Box>
                            )}
                            {pwSuccess && (
                                <Box bg="pasture.50" border="1px solid" borderColor="pasture.200" borderRadius="lg" px={4} py={3}>
                                    <Text fontSize="sm" color="pasture.700" fontWeight="500">Senha alterada com sucesso!</Text>
                                </Box>
                            )}

                            <Flex justify="flex-end">
                                <Button
                                    bg="pasture.500" color="white"
                                    _hover={{ bg: "pasture.600" }}
                                    size="sm" px={5} fontWeight="600"
                                    onClick={handlePasswordSave}
                                    loading={pwLoading}
                                >
                                    Alterar senha
                                </Button>
                            </Flex>
                        </Stack>
                    </Box>
                </Stack>
            </Box>
        </Box>
    );
}
