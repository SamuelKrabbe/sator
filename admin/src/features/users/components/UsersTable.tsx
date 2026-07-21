import {
    Box,
    Flex,
    Text,
    Button,
    HStack,
    Heading,
} from "@chakra-ui/react";
import { useState } from "react";
import { LuTrash2 } from "react-icons/lu";
import { MdAdd, MdOutlinePeopleAlt } from "react-icons/md";
import { ErrorState, LoadingSpinner, SearchBar } from "@/components/common";
import { toaster } from "@/components/ui";
import { useAuth } from "@/features/auth";
import { 
  type UserResponse, 
  type CreateUserRequest,
  useUsers,
  UserDialog
} from "@/features/users";

export function UsersTable() {
    const { users, isLoading, error, create, remove, refetch } = useUsers();
    const { user: me, userIsOwner } = useAuth();
    const [search, setSearch] = useState("");
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<UserResponse | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const isMe = (user: UserResponse) => user.id === me?.id;

    const filtered: UserResponse[] = users.filter(
        (u) =>
            u.name?.toLowerCase().includes(search.toLowerCase()) ||
            u.email?.toLowerCase().includes(search.toLowerCase())
    );

    const handleSubmit = async (data: { email?: string }) => {
        try {
            await create({ email: data.email! } as CreateUserRequest);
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
        refetch();
    };

    const handleInvite = () => { setEditingUser(null); setDialogOpen(true); };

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
    if (error) {
        return (
            <Box flex="1" minH="100vh" bg="bg">
                <Box px={{ base: 4, md: 8 }} py={{ base: 5, md: 8 }}>
                    <ErrorState message="Não foi possível carregar os usuários." onRetry={refetch} />
                </Box>
            </Box>
        );
    }

    return (
        <>
            <Box flex="1" minH="100vh" bg="bg">
                <Box px={{ base: 4, md: 8 }} py={{ base: 5, md: 8 }}>
                    {/* Header */}
                    <Flex
                      direction={{ base: "column", md: "row" }}
                      justify="space-between"
                      align={{ base: "flex-start", md: "center" }}
                      gap={3}
                      mb={{ base: 5, md: 8 }}
                    >
                      <Heading fontSize={{ base: "xl", md: "2xl" }} fontWeight="700" color="text">
                        Usuários
                      </Heading>
                    </Flex>

                    {/* Search + Add */}
                    <Flex align="center" gap={2} mb={6}>
                        <Box flex="1" minW={0}>
                            <SearchBar
                                value={search}
                                placeholder="Buscar usuário..."
                                onChange={(val) => setSearch(val)}
                            />
                        </Box>
                        {userIsOwner && (
                            <Button
                                bg="pasture.500"
                                color="white"
                                size="md"
                                fontWeight="600"
                                flexShrink={0}
                                _hover={{ bg: "pasture.600" }}
                                onClick={handleInvite}
                            >
                                <MdAdd />
                                <Box as="span" display={{ base: "none", sm: "inline" }}>
                                    Convidar usuário
                                </Box>
                            </Button>
                        )}
                    </Flex>

                    {filtered.length === 0 ? (
                        <Flex direction="column" align="center" gap={2} py={12}>
                            <Box color="pasture.300" fontSize="28px"><MdOutlinePeopleAlt /></Box>
                            <Text color="muted" fontSize="sm">Nenhum usuário encontrado.</Text>
                        </Flex>
                    ) : (
                        <Flex direction="column" gap={3}>
                            {filtered.map((user) => (
                                <Box
                                    key={user.id}
                                    bg={isMe(user) ? "pasture.50/60" : "surface"}
                                    border="1px solid"
                                    borderColor={isMe(user) ? "pasture.200" : "border"}
                                    borderRadius="2xl"
                                    px={4}
                                    py={3}
                                >
                                    <Flex justify="space-between" align="center" gap={2}>
                                        <Box minW={0}>
                                            <Text fontSize="sm" fontWeight="600" color="text" truncate>
                                                {user.name ?? "—"}
                                            </Text>
                                            <Text fontSize="xs" color="muted" truncate>
                                                {user.email}
                                            </Text>
                                        </Box>
                                        <HStack gap={2} flexShrink={0}>
                                            {!isMe(user) && (
                                              <HStack gap={1}>
                                                  <Box
                                                      w="6px" h="6px" borderRadius="full"
                                                      bg={user.pending ? "warning.600" : "pasture.500"}
                                                  />
                                                  <Text fontSize="xs" fontWeight="500" color={user.pending ? "warning.600" : "pasture.500"}>
                                                      {user.pending ? "Pendente" : "Ativo"}
                                                  </Text>
                                              </HStack>
                                            )}
                                            {userIsOwner && !isMe(user) && (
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
                                            )}
                                        </HStack>
                                    </Flex>
                                </Box>
                            ))}
                        </Flex>
                    )}
                </Box>
            </Box>

            <UserDialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                onSubmit={handleSubmit}
                user={editingUser}
            />
        </>
    );
}
