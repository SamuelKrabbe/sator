import {
    Box,
    Flex,
    Text,
    Button,
    HStack,
    Heading,
    Image,
} from "@chakra-ui/react";
import { useState } from "react";
import { LuCrown, LuTrash2 } from "react-icons/lu";
import { MdAdd, MdOutlineAccountCircle, MdOutlinePeopleAlt } from "react-icons/md";
import { ErrorState, LoadingSpinner, SearchBar, TablePagination } from "@/components/common";
import { toaster } from "@/components/ui";
import { useAuth } from "@/features/auth";
import { useImageURLs } from "@/features/images";
import {
  type UserResponse,
  type CreateUserRequest,
  useUsers,
  UserDialog
} from "@/features/users";
import { useLanguage } from "@/i18n";

function UserAvatar({ name, email, url }: { name?: string | null; email: string; url: string | undefined }) {
    const initials = name
        ? name.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase()
        : null;

    return (
        <Flex
            align="center"
            justify="center"
            w={9}
            h={9}
            borderRadius="full"
            bg={{ _light: "green.100", _dark: "green.800" }}
            color={{ _light: "green.700", _dark: "green.300" }}
            flexShrink={0}
            fontWeight="700"
            fontSize="xs"
            letterSpacing="0.05em"
            overflow="hidden"
        >
            {url ? (
                <Image src={url} alt={name ?? email} w="full" h="full" objectFit="cover" borderRadius="full" />
            ) : initials ? (
                initials
            ) : (
                <MdOutlineAccountCircle size={18} />
            )}
        </Flex>
    );
}

const PAGE_SIZE = 10;

export function UsersTable() {
    const { users, isLoading, error, create, remove, promote, refetch } = useUsers();
    const { user: me, userIsSuperuser } = useAuth();
    const { t } = useLanguage();
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<UserResponse | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [promotingId, setPromotingId] = useState<string | null>(null);

    const isMe = (user: UserResponse) => user.id === me?.id;

    const filtered: UserResponse[] = users.filter(
        (u) =>
            u.name?.toLowerCase().includes(search.toLowerCase()) ||
            u.email?.toLowerCase().includes(search.toLowerCase())
    );

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const avatarUrls = useImageURLs(paginated.map((u) => u.avatar_image_id));

    const handleSubmit = async (data: { email?: string }) => {
        try {
            const created = await create({ email: data.email! } as CreateUserRequest);
            if (created.emailSent === false) {
                toaster.create({
                    title: t('users.inviteEmailFailedToast'),
                    description: t('users.inviteEmailFailedDescription', { email: data.email ?? "" }),
                    type: "warning",
                    duration: 5000,
                    closable: true,
                });
            } else {
                toaster.create({
                    title: t('users.inviteSentToast'),
                    description: t('users.inviteSentDescription', { email: data.email ?? "" }),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            }
        } catch (err) {
            const message = err instanceof Error ? err.message : null;
            const knownErrors: Record<string, string> = {
                "email already in use": t('users.emailInUseError'),
            };
            toaster.create({
                title: t('users.inviteErrorToast'),
                description: (message && knownErrors[message]) ?? t('users.inviteErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        }
        refetch();
    };

    const handleInvite = () => { setEditingUser(null); setDialogOpen(true); };

    const handlePromoteClick = async (id: string) => {
        if (promotingId === id) {
            const user = users.find((u) => u.id === id);
            try {
                await promote(id);
                setPromotingId(null);
                toaster.create({
                    title: t('users.promotedToast'),
                    description: t('users.promotedDescription', { name: user?.name ?? user?.email ?? "" }),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            } catch {
                setPromotingId(null);
                toaster.create({
                    title: t('users.promoteErrorToast'),
                    description: t('users.promoteErrorDescription'),
                    type: "error",
                    duration: 4000,
                    closable: true,
                });
            }
        } else {
            setPromotingId(id);
        }
    };

    const handleDeleteClick = async (id: string) => {
        if (deletingId === id) {
            const user = users.find((u) => u.id === id);
            try {
                await remove(id);
                setDeletingId(null);
                toaster.create({
                    title: t('users.removedToast'),
                    description: t('users.removedDescription', { name: user?.name ?? user?.email ?? "" }),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            } catch {
                setDeletingId(null);
                toaster.create({
                    title: t('users.removeErrorToast'),
                    description: t('users.removeErrorDescription'),
                    type: "error",
                    duration: 4000,
                    closable: true,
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
                    <ErrorState message={t('users.loadError')} onRetry={refetch} />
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
                        {t('users.pageTitle')}
                      </Heading>
                    </Flex>

                    {/* Search + Add */}
                    <Flex align="center" gap={2} mb={6}>
                        <Box flex="1" minW={0}>
                            <SearchBar
                                value={search}
                                placeholder={t('users.searchPlaceholder')}
                                onChange={(val) => { setSearch(val); setPage(1); }}
                            />
                        </Box>
                        {userIsSuperuser && (
                            <Button
                                bg="primary"
                                color={{ _light: "white", _dark: "gray.900" }}
                                size="md"
                                fontWeight="600"
                                flexShrink={0}
                                _hover={{ bg: "primaryHover" }}
                                onClick={handleInvite}
                            >
                                <MdAdd />
                                <Box as="span" display={{ base: "none", sm: "inline" }}>
                                    {t('users.inviteButton')}
                                </Box>
                            </Button>
                        )}
                    </Flex>

                    {paginated.length === 0 ? (
                        <Flex direction="column" align="center" gap={2} py={12}>
                            <Box color={{ _light: "pasture.300", _dark: "pasture.700" }} fontSize="28px"><MdOutlinePeopleAlt /></Box>
                            <Text color="muted" fontSize="sm">{t('users.emptyState')}</Text>
                        </Flex>
                    ) : (
                        <Flex direction="column" gap={3}>
                            {paginated.map((user) => (
                                <Box
                                    key={user.id}
                                    bg={isMe(user) ? { _light: "pasture.50/60", _dark: "pasture.900/40" } : "surface"}
                                    border="1px solid"
                                    borderColor={isMe(user) ? { _light: "pasture.200", _dark: "pasture.700" } : "border"}
                                    borderRadius="2xl"
                                    px={4}
                                    py={3}
                                >
                                    <Flex
                                        direction={{ base: "column", sm: "row" }}
                                        justify="space-between"
                                        align={{ base: "stretch", sm: "center" }}
                                        gap={{ base: 2.5, sm: 3 }}
                                    >
                                        <HStack gap={3} minW={0}>
                                            <UserAvatar name={user.name} email={user.email} url={avatarUrls[user.avatar_image_id ?? ""]} />
                                            <Box minW={0}>
                                                <HStack gap={1.5}>
                                                    <Text fontSize="sm" fontWeight="600" color="text" truncate>
                                                        {user.name ?? "—"}
                                                    </Text>
                                                    {user.is_superuser && (
                                                        <Box
                                                            color={{ _light: "yellow.600", _dark: "yellow.400" }}
                                                            flexShrink={0}
                                                            title={t('users.superuserLabel')}
                                                            aria-label={t('users.superuserLabel')}
                                                        >
                                                            <LuCrown size={13} />
                                                        </Box>
                                                    )}
                                                </HStack>
                                                <Text fontSize="xs" color="muted" truncate>
                                                    {user.email}
                                                </Text>
                                            </Box>
                                        </HStack>
                                        <HStack gap={2} justify={{ base: "flex-end", sm: "flex-start" }} flexShrink={0} wrap="wrap">
                                            {!isMe(user) && (
                                              <HStack gap={1}>
                                                  <Box
                                                      w="6px" h="6px" borderRadius="full"
                                                      bg={user.pending ? "warning.600" : { _light: "pasture.500", _dark: "pasture.400" }}
                                                  />
                                                  <Text fontSize="xs" fontWeight="500" color={user.pending ? "warning.600" : { _light: "pasture.500", _dark: "pasture.400" }}>
                                                      {user.pending ? t('users.pendingStatus') : t('users.activeStatus')}
                                                  </Text>
                                              </HStack>
                                            )}
                                            {userIsSuperuser && !isMe(user) && !user.is_superuser && !user.pending && (
                                                <Button
                                                    size="xs"
                                                    variant="ghost"
                                                    borderRadius="md"
                                                    px={2}
                                                    fontWeight="500"
                                                    color={promotingId === user.id ? "white" : "muted"}
                                                    bg={promotingId === user.id ? { _light: "pasture.600", _dark: "pasture.500" } : "transparent"}
                                                    _hover={{
                                                        color: promotingId === user.id ? "white" : { _light: "pasture.600", _dark: "pasture.400" },
                                                        bg: promotingId === user.id ? { _light: "pasture.700", _dark: "pasture.600" } : { _light: "pasture.50", _dark: "pasture.900" },
                                                    }}
                                                    onClick={() => handlePromoteClick(user.id)}
                                                    onBlur={() => setPromotingId(null)}
                                                >
                                                    {promotingId === user.id ? t('users.confirmButton') : t('users.promoteButton')}
                                                </Button>
                                            )}
                                            {userIsSuperuser && !isMe(user) && !user.is_superuser && (
                                                <Button
                                                    size="xs"
                                                    variant="ghost"
                                                    borderRadius="md"
                                                    px={2}
                                                    fontWeight="500"
                                                    color={deletingId === user.id ? "white" : "muted"}
                                                    bg={deletingId === user.id ? "red.500" : "transparent"}
                                                    _hover={{
                                                        color: deletingId === user.id ? "white" : { _light: "red.500", _dark: "red.400" },
                                                        bg: deletingId === user.id ? "red.600" : { _light: "red.50", _dark: "red.900" },
                                                    }}
                                                    onClick={() => handleDeleteClick(user.id)}
                                                    onBlur={() => setDeletingId(null)}
                                                >
                                                    {deletingId === user.id ? t('users.confirmButton') : <LuTrash2 />}
                                                </Button>
                                            )}
                                        </HStack>
                                    </Flex>
                                </Box>
                            ))}
                        </Flex>
                    )}

                    <TablePagination
                        page={page}
                        totalPages={totalPages}
                        totalRecords={filtered.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setPage}
                    />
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
