import {
    Box,
    Button,
    Field,
    Input,
    Text,
    VStack,
} from "@chakra-ui/react";
import { MdVerifiedUser, MdLock, MdMailOutline } from "react-icons/md";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toaster } from "@/components/ui";
import { AuthCard } from "./AuthCard";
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
        <AuthCard
            icon={MdVerifiedUser}
            title="Criar conta"
            subtitle="Preencha os dados para se registrar"
            footer={
                <Text textStyle="bodySm" color="muted" textAlign="center">
                    <Button
                        type="button"
                        variant="plain"
                        textStyle="label"
                        color="primary"
                        _hover={{ color: "primary.hover" }}
                        onClick={() => navigate("/sign-in")}
                    >
                        Já tem uma conta?
                    </Button>
                </Text>
            }
        >
            <form onSubmit={handleSubmit}>
                <VStack gap={4} align="stretch">
                    <Field.Root required>
                        <Field.Label textStyle="label" color="text" mb={1}>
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
                        <Field.Label textStyle="label" color="text" mb={1}>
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

                    <Field.Root required invalid={passwordMismatch}>
                        <Field.Label textStyle="label" color="text" mb={1}>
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
                                pl={8}
                                textStyle="body"
                                borderColor={passwordMismatch ? "danger" : "border"}
                                _focus={{
                                    borderColor: passwordMismatch ? "danger" : "primary",
                                    boxShadow: passwordMismatch
                                        ? "0 0 0 1px var(--chakra-colors-danger)"
                                        : "0 0 0 1px var(--chakra-colors-primary)",
                                }}
                            />
                        </Box>
                        {passwordMismatch && (
                            <Field.ErrorText textStyle="bodySm">
                                As senhas não coincidem
                            </Field.ErrorText>
                        )}
                    </Field.Root>

                    <Button
                        type="submit"
                        bg="primary"
                        color="onPrimary"
                        size="md"
                        w="full"
                        mt={1}
                        loading={loading}
                        loadingText="Criando conta..."
                        disabled={passwordMismatch}
                        _hover={{ bg: "primary.hover" }}
                        _active={{ bg: "primary.active" }}
                        textStyle="label"
                        borderRadius="control"
                    >
                        Criar conta
                    </Button>
                </VStack>
            </form>
        </AuthCard>
    );
}
