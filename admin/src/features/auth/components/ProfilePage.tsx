import {
    Box,
    Flex,
    Text,
    Button,
    Input,
    Stack,
    Field,
    Separator,
    Image,
    Spinner,
} from "@chakra-ui/react";
import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MdOutlineAccountCircle, MdLockOutline, MdCheckCircleOutline, MdErrorOutline } from "react-icons/md";
import { TbArrowsTransferUp } from "react-icons/tb";
import { FiTrash2, FiLogOut } from "react-icons/fi";
import { LuCamera } from "react-icons/lu";
import { toaster } from "@/components/ui";
import { useUsers } from "@/features/users";
import { useAuth, DeleteAccountDialog, RemoveAvatarDialog } from "@/features/auth";
import { useImageURL } from "@/features/images";
import {
  type TransferOwnershipRequest,
  useSystem,
  TransferOwnershipDialog
} from "@/features/system";

const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ["image/png", "image/svg+xml", "image/webp", "image/jpeg"];

function SectionCard({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
    return (
        <Box
            bg="surface"
            borderRadius="2xl"
            border="1px solid"
            borderColor="border"
            overflow="hidden"
        >
            <Flex
                align="center"
                gap={3}
                px={{ base: 4, md: 6 }}
                py={4}
                borderBottom="1px solid"
                borderColor="border"
                bg="gray.50"
            >
                <Flex
                    align="center"
                    justify="center"
                    w={8}
                    h={8}
                    borderRadius="lg"
                    bg="pasture.50"
                    color="pasture.600"
                >
                    {icon}
                </Flex>
                <Text fontWeight="600" fontSize="sm" color="text" letterSpacing="-0.01em">
                    {title}
                </Text>
            </Flex>
            <Box p={{ base: 4, md: 6 }}>{children}</Box>
        </Box>
    );
}

function StatusBanner({ type, message }: { type: "success" | "error"; message: string }) {
    const isSuccess = type === "success";
    return (
        <Flex
            align="center"
            gap={2.5}
            px={4}
            py={3}
            borderRadius="lg"
            bg={isSuccess ? "pasture.50" : "red.50"}
            border="1px solid"
            borderColor={isSuccess ? "pasture.200" : "red.200"}
        >
            <Box color={isSuccess ? "pasture.600" : "red.500"} flexShrink={0}>
                {isSuccess ? <MdCheckCircleOutline size={16} /> : <MdErrorOutline size={16} />}
            </Box>
            <Text fontSize="sm" color={isSuccess ? "pasture.700" : "red.600"} fontWeight="500">
                {message}
            </Text>
        </Flex>
    );
}

export function ProfilePage() {
    const navigate = useNavigate();
    const { user, setUser, userIsOwner, refetchUser, handleLogout } = useAuth();
    const { users, update, remove } = useUsers();

    const { transfer: transferOwnership } = useSystem();
    const [transferOwnershipDialogOpen, setTransferOwnershipDialogOpen] = useState(false);
    const [deleteAccountDialogOpen, setDeleteAccountDialogOpen] = useState(false);
    const [deleteLoading, setDeleteLoading] = useState(false);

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

    const avatarInputRef = useRef<HTMLInputElement>(null);
    const [avatarLoading, setAvatarLoading] = useState(false);
    const [avatarError, setAvatarError] = useState<string | null>(null);
    const [removeAvatarDialogOpen, setRemoveAvatarDialogOpen] = useState(false);
    const { url: avatarUrl } = useImageURL(user?.avatar_image_id);

    const initials = (user?.name ?? user?.email ?? "?")
        .split(" ")
        .map((w: string) => w[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();

    const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
            setAvatarError("Formato inválido. Use PNG, SVG, WebP ou JPG.");
            if (avatarInputRef.current) avatarInputRef.current.value = "";
            return;
        }
        if (file.size > MAX_AVATAR_SIZE_BYTES) {
            setAvatarError("Arquivo muito grande. Máximo 5MB.");
            if (avatarInputRef.current) avatarInputRef.current.value = "";
            return;
        }

        setAvatarError(null);
        setAvatarLoading(true);
        try {
            await update(user!.id, { name: user?.name ?? "", email: user!.email, password: "", avatar: file });
            refetchUser();
            toaster.create({
                title: "Foto atualizada",
                description: "Sua foto de perfil foi atualizada com sucesso.",
                type: "success",
                duration: 3000,
            });
        } catch {
            setAvatarError("Falha no upload. Tente novamente.");
        } finally {
            setAvatarLoading(false);
            if (avatarInputRef.current) avatarInputRef.current.value = "";
        }
    };

    const handleAvatarRemove = async () => {
        if (avatarLoading) return;

        setAvatarError(null);
        setAvatarLoading(true);
        try {
            await update(user!.id, { name: user?.name ?? "", email: user!.email, password: "", remove_avatar: true });
            refetchUser();
            toaster.create({
                title: "Foto removida",
                description: "Sua foto de perfil foi removida com sucesso.",
                type: "success",
                duration: 3000,
            });
        } catch {
            setAvatarError("Falha ao remover a foto. Tente novamente.");
        } finally {
            setAvatarLoading(false);
        }
    };

    const handleTransfer = async (data: TransferOwnershipRequest) => {
        await transferOwnership(data);
        refetchUser();
        toaster.create({
            title: "Transferência feita com sucesso",
            description: `Propriedade transferida para ${users.find(u => u.id === data.to_id)?.email}.`,
            type: "success",
            duration: 3000,
        });
    };

    const handleDeleteAccount = async () => {
        setDeleteLoading(true);
        try {
            await remove(user?.id ?? "");
            handleLogout();
            setUser(null);
            navigate("/sign-in");
        } catch {
            toaster.create({
                title: "Erro ao deletar conta",
                description: "Não foi possivel deletar a conta. Tente novamente.",
                type: "error",
                duration: 4000,
            });
        } finally {
            setDeleteLoading(false);
        }
    };

    const handleNameSave = async () => {
        setNameError(null);
        setNameSuccess(false);
        if (!name.trim()) {
            setNameError("O nome não pode estar vazio.");
            return;
        }
        setNameLoading(true);
        try {
            await update(user!.id, { name: name.trim(), email: user!.email, password: "" });
            setNameSuccess(true);
            refetchUser();
            setTimeout(() => setNameSuccess(false), 3000);
        } catch (err) {
            console.log(err instanceof Error ? err.message : "");
            setNameError("Erro ao atualizar nome.");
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
            await update(user!.id, { name: user?.name ?? "", email: user!.email, password: newPassword });
            setPwSuccess(true);
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            setTimeout(() => setPwSuccess(false), 3000);
        } catch (err) {
            console.log(err instanceof Error ? err.message : "");
            setPwError("Erro ao atualizar senha.");
        } finally {
            setPwLoading(false);
        }
    };

    return (
        <>
            <Box flex="1" minH="100vh" bg="bg">
                {/* Page header */}
                <Box
                    px={{ base: 4, md: 10 }}
                    py={{ base: 4, md: 6 }}
                    borderBottom="1px solid"
                    borderColor="border"
                    bg="surface"
                >
                    <Text fontSize="lg" fontWeight="700" color="text" letterSpacing="-0.02em">
                        Meu perfil
                    </Text>
                    <Text fontSize="sm" color="muted" mt={0.5}>
                        Gerencie suas informações pessoais e segurança
                    </Text>
                </Box>

                <Box px={{ base: 4, md: 10 }} py={{ base: 6, md: 8 }}>
                    <Flex 
                        direction={{ base: "column", md: "row" }} 
                        gap={{ base: 6, md: 8 }} 
                        alignItems={{ base: "stretch", lg: "flex-start" }}
                    >
                        <Flex
                            display={{ base: "contents", md: "flex" }}
                            direction="column"
                            flexShrink={0}
                            position={{ md: "sticky" }}
                            top={{ md: 8 }}
                            gap={{ md: 4 }}
                        >
                            <Box order={{ base: 1, md: "unset" }} w="full">
                                <Box
                                    bg="surface"
                                    borderRadius="2xl"
                                    border="1px solid"
                                    borderColor="border"
                                    overflow="hidden"
                                >
                                    <Flex
                                        direction="column"
                                        align="center"
                                        gap={3}
                                        px={{ base: 4, md: 6 }}
                                        py={8}
                                        bgGradient="to-b"
                                        gradientFrom="pasture.600"
                                        gradientTo="pasture.700"
                                    >
                                        <Box
                                            position="relative"
                                            cursor={avatarLoading ? "not-allowed" : "pointer"}
                                            onClick={() => !avatarLoading && avatarInputRef.current?.click()}
                                        >
                                            <input
                                                ref={avatarInputRef}
                                                type="file"
                                                accept="image/png,image/svg+xml,image/webp,image/jpeg"
                                                style={{ display: "none" }}
                                                onChange={handleAvatarChange}
                                            />
                                            <Flex
                                                align="center"
                                                justify="center"
                                                w={16}
                                                h={16}
                                                borderRadius="full"
                                                bg="whiteAlpha.200"
                                                color="white"
                                                fontWeight="700"
                                                fontSize="xl"
                                                boxShadow="lg"
                                                letterSpacing="-0.02em"
                                                border="2px solid"
                                                borderColor="whiteAlpha.400"
                                                overflow="hidden"
                                            >
                                                {avatarLoading ? (
                                                    <Spinner size="sm" color="white" />
                                                ) : avatarUrl ? (
                                                    <Image
                                                        src={avatarUrl}
                                                        alt={user?.name ?? user?.email ?? "Avatar"}
                                                        w="full"
                                                        h="full"
                                                        objectFit="cover"
                                                        borderRadius="full"
                                                    />
                                                ) : (
                                                    initials
                                                )}
                                            </Flex>
                                            <Flex
                                                position="absolute"
                                                bottom={0}
                                                right={0}
                                                align="center"
                                                justify="center"
                                                w={6}
                                                h={6}
                                                borderRadius="full"
                                                bg="white"
                                                color="pasture.600"
                                                border="2px solid"
                                                borderColor="pasture.700"
                                                boxShadow="sm"
                                            >
                                                <LuCamera size={12} />
                                            </Flex>
                                        </Box>

                                        {avatarUrl && (
                                            <Text
                                                fontSize="xs"
                                                color="whiteAlpha.700"
                                                fontWeight="500"
                                                cursor={avatarLoading ? "not-allowed" : "pointer"}
                                                _hover={avatarLoading ? undefined : { color: "white", textDecoration: "underline" }}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (!avatarLoading) setRemoveAvatarDialogOpen(true);
                                                }}
                                                role="button"
                                            >
                                                Remover foto
                                            </Text>
                                        )}
                                        <Box textAlign="center">
                                            <Text fontWeight="700" fontSize="md" color="white" letterSpacing="-0.01em">
                                                {user?.name || "—"}
                                            </Text>
                                            <Text fontSize="sm" color="whiteAlpha.700" mt={0.5} wordBreak="auto-phrase">
                                                {user?.email}
                                            </Text>
                                        </Box>
                                    </Flex>

                                    {avatarError && (
                                        <Box px={{ base: 4, md: 6 }} pt={3}>
                                            <StatusBanner type="error" message={avatarError} />
                                        </Box>
                                    )}

                                    <Stack gap={0} divideY="1px" divideColor="border">
                                        <Flex px={5} py={3.5} justify="space-between" align="center">
                                            <Text fontSize="xs" fontWeight="600" color="muted" textTransform="uppercase" letterSpacing="0.06em">
                                                Nome
                                            </Text>
                                            <Text fontSize="sm" color="text" fontWeight="500">
                                                {user?.name || "—"}
                                            </Text>
                                        </Flex>
                                    </Stack>
                                </Box>
                            </Box>

                            {/* Actions & Danger Zone - Last on Mobile (order 3), normal flow on Desktop */}
                            <Stack order={{ base: 3, md: "unset" }} gap={{ base: 6, md: 4 }} w="full">
                                {/* Actions */}
                                <Stack gap={2}>
                                    {userIsOwner && (
                                        <Button
                                            variant="ghost"
                                            color="gray.700"
                                            border="1px solid"
                                            borderColor="border"
                                            bg="surface"
                                            _hover={{ bg: "gray.50" }}
                                            onClick={() => setTransferOwnershipDialogOpen(true)}
                                            w="full"
                                            justifyContent="flex-start"
                                            gap={2}
                                            fontWeight="500"
                                            fontSize="sm"
                                        >
                                            <TbArrowsTransferUp />
                                            Transferir propriedade
                                        </Button>
                                    )}
                                    <Button
                                        variant="ghost"
                                        color="gray.600"
                                        border="1px solid"
                                        borderColor="border"
                                        bg="surface"
                                        _hover={{ bg: "gray.50" }}
                                        onClick={handleLogout}
                                        w="full"
                                        justifyContent="flex-start"
                                        gap={2}
                                        fontWeight="500"
                                        fontSize="sm"
                                    >
                                        <FiLogOut />
                                        Sair da conta
                                    </Button>
                                </Stack>

                                {/* Danger zone */}
                                <Box
                                    border="1px solid"
                                    borderColor="red.200"
                                    borderRadius="xl"
                                    p={4}
                                    bg="red.50"
                                >
                                    <Text fontSize="xs" fontWeight="700" color="red.600" textTransform="uppercase" letterSpacing="0.06em" mb={3}>
                                        Zona de perigo
                                    </Text>
                                    <Button
                                        variant="ghost"
                                        color="red.600"
                                        border="1px solid"
                                        borderColor="red.200"
                                        bg="white"
                                        _hover={{ bg: "red.100", borderColor: "red.300" }}
                                        onClick={() => setDeleteAccountDialogOpen(true)}
                                        w="full"
                                        justifyContent="flex-start"
                                        gap={2}
                                        fontWeight="500"
                                        fontSize="sm"
                                    >
                                        <FiTrash2 />
                                        Deletar conta
                                    </Button>
                                </Box>
                            </Stack>
                        </Flex>

                        {/* Right Side: Forms - Middle on Mobile (order 2), normal flow on Desktop */}
                        <Stack order={{ base: 2, md: "unset" }} flex={1} w="full" gap={6}>
                            <SectionCard icon={<MdOutlineAccountCircle size={16} />} title="Nome de exibição">
                                <Stack gap={4}>
                                    <Field.Root>
                                        <Field.Label fontSize="xs" fontWeight="600" color="muted" textTransform="uppercase" letterSpacing="0.06em">
                                            Nome
                                        </Field.Label>
                                        <Input
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            placeholder="Seu nome completo"
                                            onKeyDown={(e) => e.key === "Enter" && handleNameSave()}
                                        />
                                    </Field.Root>

                                    {nameError && <StatusBanner type="error" message={nameError} />}
                                    {nameSuccess && <StatusBanner type="success" message="Nome atualizado com sucesso!" />}

                                    <Flex justify={{ base: "stretch", md: "flex-end" }}>
                                        <Button
                                            bg="pasture.600"
                                            color="white"
                                            _hover={{ bg: "pasture.700" }}
                                            size="sm"
                                            px={5}
                                            fontWeight="600"
                                            fontSize="sm"
                                            borderRadius="lg"
                                            onClick={handleNameSave}
                                            loading={nameLoading}
                                            w={{ base: "full", md: "auto" }}
                                        >
                                            Salvar alterações
                                        </Button>
                                    </Flex>
                                </Stack>
                            </SectionCard>

                            <SectionCard icon={<MdLockOutline size={16} />} title="Alterar senha">
                                <Stack gap={4}>
                                    <Field.Root>
                                        <Field.Label fontSize="xs" fontWeight="600" color="muted" textTransform="uppercase" letterSpacing="0.06em">
                                            Senha atual
                                        </Field.Label>
                                        <Input
                                            type="password"
                                            value={currentPassword}
                                            onChange={(e) => setCurrentPassword(e.target.value)}
                                            placeholder="••••••••"
                                        />
                                    </Field.Root>

                                    <Separator />

                                    <Field.Root>
                                        <Field.Label fontSize="xs" fontWeight="600" color="muted" textTransform="uppercase" letterSpacing="0.06em">
                                            Nova senha
                                        </Field.Label>
                                        <Input
                                            type="password"
                                            value={newPassword}
                                            onChange={(e) => setNewPassword(e.target.value)}
                                            placeholder="Mínimo 8 caracteres"
                                        />
                                    </Field.Root>

                                    <Field.Root>
                                        <Field.Label fontSize="xs" fontWeight="600" color="muted" textTransform="uppercase" letterSpacing="0.06em">
                                            Confirmar nova senha
                                        </Field.Label>
                                        <Input
                                            type="password"
                                            value={confirmPassword}
                                            onChange={(e) => setConfirmPassword(e.target.value)}
                                            placeholder="Repita a nova senha"
                                            onKeyDown={(e) => e.key === "Enter" && handlePasswordSave()}
                                        />
                                    </Field.Root>

                                    {newPassword.length > 0 && (
                                        <Flex gap={1.5} align="center">
                                            {[...Array(4)].map((_, i) => {
                                                const strength = Math.min(Math.floor(newPassword.length / 3), 4);
                                                const colors = ["red.400", "orange.400", "yellow.400", "pasture.500"];
                                                return (
                                                    <Box
                                                        key={i}
                                                        h="3px"
                                                        flex={1}
                                                        borderRadius="full"
                                                        bg={i < strength ? colors[strength - 1] : "gray.200"}
                                                        transition="background 0.2s"
                                                    />
                                                );
                                            })}
                                            <Text fontSize="xs" color="muted" ml={1} whiteSpace="nowrap">
                                                {newPassword.length < 4 ? "Fraca" : newPassword.length < 8 ? "Razoável" : newPassword.length < 12 ? "Boa" : "Forte"}
                                            </Text>
                                        </Flex>
                                    )}

                                    {pwError && <StatusBanner type="error" message={pwError} />}
                                    {pwSuccess && <StatusBanner type="success" message="Senha alterada com sucesso!" />}

                                    <Flex justify={{ base: "stretch", md: "flex-end" }}>
                                        <Button
                                            bg="pasture.600"
                                            color="white"
                                            _hover={{ bg: "pasture.700" }}
                                            size="sm"
                                            px={5}
                                            fontWeight="600"
                                            fontSize="sm"
                                            borderRadius="lg"
                                            onClick={handlePasswordSave}
                                            loading={pwLoading}
                                            w={{ base: "full", md: "auto" }}
                                        >
                                            Alterar senha
                                        </Button>
                                    </Flex>
                                </Stack>
                            </SectionCard>
                        </Stack>
                    </Flex>
                </Box>
            </Box>

            <TransferOwnershipDialog
                open={transferOwnershipDialogOpen}
                onClose={() => setTransferOwnershipDialogOpen(false)}
                onSubmit={handleTransfer}
            />
            <DeleteAccountDialog
                open={deleteAccountDialogOpen}
                onClose={() => setDeleteAccountDialogOpen(false)}
                onConfirm={handleDeleteAccount}
                isLoading={deleteLoading}
            />
            <RemoveAvatarDialog
                open={removeAvatarDialogOpen}
                onClose={() => setRemoveAvatarDialogOpen(false)}
                onConfirm={handleAvatarRemove}
                isLoading={avatarLoading}
            />
        </>
    );
}
