import { useState } from "react";
import {
    Box,
    Flex,
    Text,
    Button,
    HStack,
    Input,
    Table,
    IconButton,
} from "@chakra-ui/react";
import type { UserResponse, UserRequest, UserRoleRequest } from "@/types";
import { LuSearch, LuTrash2, LuPencil, LuChevronLeft, LuChevronRight } from "react-icons/lu";
import { MdAdd, MdOutlinePeopleAlt } from "react-icons/md";
import { useUsers } from "@/hooks/users";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { UserModal } from "@/components/UserModal";
import { toaster } from "@/components/ui/toaster";

const PAGE_SIZE = 10;

const ROLE_STYLES: Record<string, { bg: string; color: string }> = {
    admin: { bg: "#FEE2E2", color: "#B91C1C" },
    manager: { bg: "#FEF9C3", color: "#A16207" },
    user: { bg: "#DCFCE7", color: "#15803D" },
};

const ROLES_LABELS: Record<string, string> = {
    admin: "Administrador",
    user: "Gerente",
};

export default function UsersTable() {
    const { users, isLoading, error, create, updateRole, remove, refetch } = useUsers();
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [modalOpen, setModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<UserResponse | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const filtered: UserResponse[] = users.filter(
        (u) =>
            u.name?.toLowerCase().includes(search.toLowerCase()) ||
            u.email?.toLowerCase().includes(search.toLowerCase())
    );

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const handleSubmit = async (data: { email?: string; role: string }) => {
        if (editingUser) {
            try {
                await updateRole(editingUser.id, { role: data.role } as UserRoleRequest);
                toaster.create({
                    title: "Perfil atualizado",
                    description: `O perfil de ${editingUser.name ?? editingUser.email} foi atualizado com sucesso.`,
                    type: "success",
                    duration: 3000,
                });
            } catch {
                toaster.create({
                    title: "Erro ao atualizar perfil",
                    description: "Não foi possível atualizar o perfil do usuário. Tente novamente.",
                    type: "error",
                    duration: 4000,
                });
            }
        } else {
            try {
                await create({ email: data.email!, role: data.role } as UserRequest);
                toaster.create({
                    title: "Convite enviado",
                    description: `Um convite foi enviado para ${data.email}.`,
                    type: "success",
                    duration: 3000,
                });
            } catch (err) {
                const message = err instanceof Error ? err.message : null;
                const knownErrors: Record<string, string> = {
                    "email already in use": "Este e-mail já está cadastrado no sistema.",
                };
                toaster.create({
                    title: "Erro ao convidar usuário",
                    description: (message && knownErrors[message]) ?? "Não foi possível enviar o convite. Verifique o e-mail e tente novamente.",
                    type: "error",
                    duration: 4000,
                });
            }
        }
        refetch();
    };

    const handleInvite = () => { setEditingUser(null); setModalOpen(true); };
    const handleEdit = (user: UserResponse) => { setEditingUser(user); setModalOpen(true); };

    const handleDeleteClick = async (id: string) => {
        if (deletingId === id) {
            const user = users.find((u) => u.id === id);
            try {
                await remove(id);
                setDeletingId(null);
                toaster.create({
                    title: "Usuário removido",
                    description: `${user?.name ?? user?.email ?? "Usuário"} foi removido do sistema.`,
                    type: "success",
                    duration: 3000,
                });
            } catch {
                setDeletingId(null);
                toaster.create({
                    title: "Erro ao remover usuário",
                    description: "Não foi possível remover o usuário. Tente novamente.",
                    type: "error",
                    duration: 4000,
                });
            }
        } else {
            setDeletingId(id);
        }
    };

    if (isLoading) return <LoadingSpinner />;
    if (error) return <Text>Erro ao carregar usuários.</Text>;

    return (
        <>
            <Box flex="1" minH="100vh" bg="bg">
                <Box px={8} py={8}>
                    {/* Search + Add */}
                    <Flex justify="space-between" align="center" mb={6}>
                        <Box position="relative" w="300px">
                            <Box
                                position="absolute" left={3} top="50%"
                                transform="translateY(-50%)" color="muted" zIndex={1} pointerEvents="none"
                            >
                                <LuSearch size={14} />
                            </Box>
                            <Input
                                pl={9}
                                placeholder="Buscar usuário..."
                                value={search}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                    setSearch(e.target.value);
                                    setPage(1);
                                }}
                                bg="surface" border="1px solid" borderColor="border"
                                borderRadius="lg" fontSize="sm" color="text"
                                _placeholder={{ color: "muted" }}
                                _focus={{ borderColor: "pasture.500", boxShadow: "0 0 0 1px {colors.pasture.600}" }}
                            />
                        </Box>
                        <Button
                            bg="pasture.500" color="white"
                            size="md" px={5} fontWeight="600"
                            _hover={{ bg: "pasture.600" }}
                            onClick={handleInvite}
                        >
                            <MdAdd />
                            Convidar usuário
                        </Button>
                    </Flex>

                    {/* Table */}
                    <Box
                        bg="surface" borderRadius="2xl" border="1px solid"
                        borderColor="border" shadow="sm" overflow="hidden"
                    >
                        <Table.Root>
                            <Table.Header>
                                <Table.Row bg="pasture.50">
                                    <Table.ColumnHeader px={6} py={4} fontSize="xs" fontWeight="700" color="muted" textTransform="uppercase" letterSpacing="wide" w="30%">Nome</Table.ColumnHeader>
                                    <Table.ColumnHeader px={6} py={4} fontSize="xs" fontWeight="700" color="muted" textTransform="uppercase" letterSpacing="wide" w="35%">E-mail</Table.ColumnHeader>
                                    <Table.ColumnHeader px={6} py={4} fontSize="xs" fontWeight="700" color="muted" textTransform="uppercase" letterSpacing="wide" w="15%">Perfil</Table.ColumnHeader>
                                    <Table.ColumnHeader px={6} py={4} fontSize="xs" fontWeight="700" color="muted" textTransform="uppercase" letterSpacing="wide">Ações</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {paginated.length === 0 ? (
                                    <Table.Row>
                                        <Table.Cell colSpan={4} px={6} py={12} textAlign="center">
                                            <Flex direction="column" align="center" gap={2}>
                                                <Box color="pasture.300" fontSize="28px"><MdOutlinePeopleAlt /></Box>
                                                <Text color="muted" fontSize="sm">Nenhum usuário encontrado.</Text>
                                            </Flex>
                                        </Table.Cell>
                                    </Table.Row>
                                ) : (
                                    paginated.map((user) => (
                                        <Table.Row
                                            key={user.id}
                                            borderTop="1px solid" borderColor="border"
                                            _hover={{ bg: "pasture.50/40" }}
                                            transition="background 0.15s"
                                        >
                                            <Table.Cell px={6} py={4} fontSize="sm" fontWeight="500" color="text">
                                                {user.name ?? "—"}
                                            </Table.Cell>
                                            <Table.Cell px={6} py={4} fontSize="sm" color="muted">
                                                {user.email}
                                            </Table.Cell>
                                            <Table.Cell px={6} py={4}>
                                                <Box
                                                    as="span"
                                                    display="inline-flex"
                                                    alignItems="center"
                                                    px="10px"
                                                    py="2px"
                                                    borderRadius="full"
                                                    fontSize="xs"
                                                    fontWeight="600"
                                                    style={{
                                                        backgroundColor: ROLE_STYLES[user.role]?.bg ?? "#F3F4F6",
                                                        color: ROLE_STYLES[user.role]?.color ?? "#374151",
                                                    }}
                                                >
                                                    {ROLES_LABELS[user.role] ?? user.role}
                                                </Box>
                                            </Table.Cell>
                                            <Table.Cell px={6} py={4}>
                                                <HStack gap={2}>
                                                    <IconButton
                                                        size="xs" variant="ghost" color="muted"
                                                        borderRadius="md" aria-label="Editar"
                                                        _hover={{ color: "pasture.700", bg: "pasture.50" }}
                                                        onClick={() => handleEdit(user)}
                                                    >
                                                        <LuPencil />
                                                    </IconButton>
                                                    <Button
                                                        size="xs"
                                                        variant="ghost"
                                                        borderRadius="md"
                                                        px={2}
                                                        fontWeight="500"
                                                        color={deletingId === user.id ? "white" : "muted"}
                                                        bg={deletingId === user.id ? "red.500" : "transparent"}
                                                        _hover={{
                                                            color: deletingId === user.id ? "white" : "red.500",
                                                            bg: deletingId === user.id ? "red.600" : "red.50",
                                                        }}
                                                        onClick={() => handleDeleteClick(user.id)}
                                                        onBlur={() => setDeletingId(null)}
                                                    >
                                                        {deletingId === user.id ? "Confirmar" : <LuTrash2 />}
                                                    </Button>
                                                </HStack>
                                            </Table.Cell>
                                        </Table.Row>
                                    ))
                                )}
                            </Table.Body>
                        </Table.Root>
                    </Box>

                    {/* Pagination */}
                    <Flex justify="space-between" align="center" mt={4}>
                        <Text fontSize="sm" color="muted">
                            Mostrando {filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} de {filtered.length} registros
                        </Text>
                        <HStack gap={1}>
                            <IconButton
                                size="sm" variant="ghost" color="muted" borderRadius="full"
                                aria-label="Anterior" disabled={page === 1}
                                onClick={() => setPage((p) => p - 1)}
                                _hover={{ bg: "pasture.50", color: "pasture.700" }}
                            >
                                <LuChevronLeft />
                            </IconButton>
                            <Text fontSize="sm" color="text" px={2}>
                                {page} / {totalPages}
                            </Text>
                            <IconButton
                                size="sm" variant="ghost" color="muted" borderRadius="full"
                                aria-label="Próxima" disabled={page === totalPages}
                                onClick={() => setPage((p) => p + 1)}
                                _hover={{ bg: "pasture.50", color: "pasture.700" }}
                            >
                                <LuChevronRight />
                            </IconButton>
                        </HStack>
                    </Flex>
                </Box>
            </Box>

            <UserModal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                onSubmit={handleSubmit}
                user={editingUser}
            />
        </>
    );
}
