import { Box, Flex, HStack, Image, Stack, Table, Text, useBreakpointValue } from "@chakra-ui/react";
import { useState } from "react";
import { MdVerifiedUser, MdDeleteOutline, MdForwardToInbox, MdAccountCircle, MdGroup, MdSearch, MdSearchOff } from "react-icons/md";
import { type CardAction, CardActions, ConfirmDialog, EmptyState, ErrorState, LoadingState, SearchBar, TablePagination } from "@/components/common";
import { ApiError } from "@/lib/api";
import { HeaderActionOverlay, toaster } from "@/components/ui";
// Caminho direto: o barrel reexporta AccountSurface, que chega a este arquivo de novo, e o ciclo
// só resolve porque todo binding é função com hoisting.
import { usePageHeader, PageActions } from "@/components/layout/PageHeaderContext";
import { CreateAction } from "@/components/layout/CreateAction";
import { useAuth } from "@/features/auth";
import { useImageURLs } from "@/features/images";
import {
  type UserResponse,
  type CreateUserRequest,
  useUsers,
  UserDialog
} from "@/features/users";
import { useLanguage } from "@/i18n";
import { density } from "@/theme/density";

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
            bg="secondaryContainer"
            color="onSecondaryContainer"
            flexShrink={0}
            fontWeight="section"
            textStyle="label"
            letterSpacing="0.05em"
            overflow="hidden"
        >
            {url ? (
                <Image src={url} alt={name ?? email} w="full" h="full" objectFit="cover" borderRadius="full" />
            ) : initials ? (
                initials
            ) : (
                <MdAccountCircle size={18} />
            )}
        </Flex>
    );
}

function StatusChip({ userId, pending }: { userId: string; pending: boolean }) {
    const { t } = useLanguage();
    return (
        <Box
            data-testid={`user-status-${userId}`}
            as="span"
            px={2}
            py={1}
            borderRadius="full"
            flexShrink={0}
            textStyle="label"
            bg={pending ? "warningContainer" : "secondaryContainer"}
            color={pending ? "onWarningContainer" : "onSecondaryContainer"}
        >
            {pending ? t('users.pendingStatus') : t('users.activeStatus')}
        </Box>
    );
}

const PAGE_SIZE = 10;

export function UsersTable() {
    usePageHeader('pageTitles.users');
    const { users, isLoading, error, create, resendInvite, remove, promote, refetch } = useUsers();
    const { user: me, userIsSuperuser } = useAuth();
    const { t } = useLanguage();
    const isTable = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false;
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<UserResponse | null>(null);
    const [deletingUser, setDeletingUser] = useState<UserResponse | null>(null);
    const [promotingUser, setPromotingUser] = useState<UserResponse | null>(null);
    const [isActing, setIsActing] = useState(false);
    const [resendingId, setResendingId] = useState<string | null>(null);

    const isMe = (user: UserResponse) => user.id === me?.id;

    const filtered: UserResponse[] = users.filter(
        (u) =>
            u.name?.toLowerCase().includes(search.toLowerCase()) ||
            u.email?.toLowerCase().includes(search.toLowerCase())
    );

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    // Uma exclusão ou sincronização pode esvaziar a última página sob quem lê.
    const currentPage = Math.min(page, totalPages);
    const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
    const { urls: avatarUrls } = useImageURLs(paginated.map((u) => u.avatar_image_id));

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
            toaster.create({
                title: t('users.inviteErrorToast'),
                description: err instanceof ApiError && err.code === 'email_unavailable'
                    ? t('users.emailInUseError')
                    : t('users.inviteErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            throw err;
        } finally {
            refetch();
        }
    };

    const handleInvite = () => { setEditingUser(null); setDialogOpen(true); };

    const handleResend = async (user: UserResponse) => {
        setResendingId(user.id);
        try {
            const sent = await resendInvite(user.id);
            if (sent.emailSent === false) {
                toaster.create({
                    title: t('users.inviteResendEmailFailedToast'),
                    description: t('users.inviteResendEmailFailedDescription', { email: user.email }),
                    type: "warning",
                    duration: 5000,
                    closable: true,
                });
            } else {
                toaster.create({
                    title: t('users.inviteResentToast'),
                    description: t('users.inviteResentDescription', { email: user.email }),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            }
        } catch (err) {
            const accepted = err instanceof ApiError && err.code === 'user_not_pending';
            toaster.create({
                title: accepted ? t('users.inviteNotPendingToast') : t('users.inviteResendErrorToast'),
                description: accepted
                    ? t('users.inviteNotPendingDescription', { email: user.email })
                    : t('users.inviteResendErrorDescription'),
                type: accepted ? "info" : "error",
                duration: 4000,
                closable: true,
            });
            // A linha está velha: o convite foi aceito enquanto isso.
            if (accepted) void refetch();
        } finally {
            setResendingId(null);
        }
    };

    const handlePromoteConfirm = async () => {
        if (!promotingUser) return;
        const user = promotingUser;
        setIsActing(true);
        try {
            await promote(user.id);
            setPromotingUser(null);
            toaster.create({
                title: t('users.promotedToast'),
                description: t('users.promotedDescription', { name: user.name ?? user.email }),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch {
            setPromotingUser(null);
            toaster.create({
                title: t('users.promoteErrorToast'),
                description: t('users.promoteErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setIsActing(false);
        }
    };

    const handleDeleteConfirm = async () => {
        if (!deletingUser) return;
        const user = deletingUser;
        setIsActing(true);
        try {
            await remove(user.id);
            setDeletingUser(null);
            toaster.create({
                title: t('users.removedToast'),
                description: t('users.removedDescription', { name: user.name ?? user.email }),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch {
            setDeletingUser(null);
            toaster.create({
                title: t('users.removeErrorToast'),
                description: t('users.removeErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setIsActing(false);
        }
    };

    // Um convite ainda não aceito não tem nome, então o endereço é a única forma de chamá-lo.
    const titleOf = (user: UserResponse) => user.name ?? user.email;
    const clearSearch = () => { setSearch(""); setPage(1); };

    const menuActions = (user: UserResponse): CardAction[] => {
        if (!userIsSuperuser || isMe(user) || user.is_superuser) return [];
        const actions: CardAction[] = [];
        if (user.pending) {
            actions.push({
                key: 'resend',
                label: t('users.resendInviteButton'),
                icon: <MdForwardToInbox />,
                disabled: resendingId === user.id,
                onSelect: () => { void handleResend(user); },
            });
        } else {
            actions.push({ key: 'promote', label: t('users.promoteButton'), icon: <MdVerifiedUser />, onSelect: () => setPromotingUser(user) });
        }
        actions.push({ key: 'delete', label: t('users.deleteAria'), icon: <MdDeleteOutline />, destructive: true, onSelect: () => setDeletingUser(user) });
        return actions;
    };
    // Uma linha sem nada a oferecer fica sem menu em vez de um vazio.
    const menu = (user: UserResponse) => {
        const actions = menuActions(user);
        return actions.length > 0 ? <CardActions actions={actions} /> : null;
    };

    const superuserMark = (user: UserResponse) => user.is_superuser && (
        <Box
            as="span"
            role="img"
            display="inline-flex"
            color="onSecondaryContainer"
            flexShrink={0}
            title={t('users.superuserLabel')}
            aria-label={t('users.superuserLabel')}
        >
            <MdVerifiedUser size={13} />
        </Box>
    );

    // Os cards no celular levam o status sob o nome: ao lado dele, "Convite pendente" deixava o endereço com dez caracteres.
    const identity = (user: UserResponse, withStatus = false) => (
        <HStack gap={3} minW={0}>
            <UserAvatar name={user.name} email={user.email} url={avatarUrls[user.avatar_image_id ?? ""]} />
            <Stack gap={0} minW={0}>
                <HStack gap={2} minW={0}>
                    <Text textStyle="body" color="text" fontWeight="medium" truncate>{titleOf(user)}</Text>
                    {superuserMark(user)}
                </HStack>
                {user.name && <Text textStyle="bodySm" color="muted" truncate>{user.email}</Text>}
                {withStatus && <Box pt={1}><StatusChip userId={user.id} pending={user.pending} /></Box>}
            </Stack>
        </HStack>
    );

    return (
        <>
            {isLoading ? (
                <LoadingState rows={5} rowHeight={density.row} columns={["36px", "1fr", "100px"]} />
            ) : error ? (
                <ErrorState message={t('users.loadError')} onRetry={refetch} />
            ) : (
                <>
                    <PageActions>
                        <HeaderActionOverlay icon={<MdSearch />} label={t('users.searchPlaceholder')} closeLabel={t('common.close')}>
                            <Box minW={{ md: "280px" }} w={{ base: "full", md: "auto" }}>
                                <SearchBar
                                    value={search}
                                    placeholder={t('users.searchPlaceholder')}
                                    onChange={(val) => { setSearch(val); setPage(1); }}
                                />
                            </Box>
                        </HeaderActionOverlay>
                        {userIsSuperuser && (
                            <CreateAction label={t('users.inviteButton')} onClick={handleInvite} />
                        )}
                    </PageActions>

                    {filtered.length === 0 ? (
                        users.length === 0 ? (
                            <EmptyState
                                icon={MdGroup}
                                title={t('users.emptyState')}
                                action={userIsSuperuser ? { label: t('users.inviteButton'), onClick: handleInvite } : undefined}
                            />
                        ) : (
                            <EmptyState
                                icon={MdSearchOff}
                                title={t('searchBar.noResults')}
                                description={t('searchBar.noResultsHint')}
                                action={{ label: t('searchBar.clear'), onClick: clearSearch }}
                            />
                        )
                    ) : isTable ? (
                        <Box bg="surface" border="1px solid" borderColor="border" borderRadius="surface" overflowX="auto">
                            <Table.Root>
                                <Table.Header>
                                    <Table.Row bg="surfaceContainer.low">
                                        <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted">{t('users.columnUser')}</Table.ColumnHeader>
                                        <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted">{t('users.columnStatus')}</Table.ColumnHeader>
                                        <Table.ColumnHeader w="56px"><Box srOnly>{t('common.moreActions')}</Box></Table.ColumnHeader>
                                    </Table.Row>
                                </Table.Header>
                                <Table.Body>
                                    {paginated.map((user) => (
                                        // A linha da própria conta logada é tingida, como era o card antigo.
                                        <Table.Row key={user.id} bg={isMe(user) ? "primaryContainer/40" : undefined}>
                                            <Table.Cell px={4} py={2}>{identity(user)}</Table.Cell>
                                            <Table.Cell px={4} py={2}><StatusChip userId={user.id} pending={user.pending} /></Table.Cell>
                                            <Table.Cell px={1} py={2}>{menu(user)}</Table.Cell>
                                        </Table.Row>
                                    ))}
                                </Table.Body>
                            </Table.Root>
                        </Box>
                    ) : (
                        <Stack as="ul" listStyleType="none" gap={0} bg="surface" border="1px solid" borderColor="border" borderRadius="surface" overflow="hidden">
                            {paginated.map((user) => (
                                <Flex
                                    as="li"
                                    key={user.id}
                                    align="center"
                                    gap={3}
                                    ps={3}
                                    pe={1}
                                    py={2}
                                    bg={isMe(user) ? "primaryContainer/40" : undefined}
                                    _notFirst={{ borderTop: "1px solid", borderColor: "border" }}
                                >
                                    <Box flex="1" minW={0}>{identity(user, true)}</Box>
                                    {menu(user)}
                                </Flex>
                            ))}
                        </Stack>
                    )}

                    {filtered.length > 0 && (
                        <TablePagination
                            page={currentPage}
                            totalPages={totalPages}
                            totalRecords={filtered.length}
                            pageSize={PAGE_SIZE}
                            onPageChange={setPage}
                        />
                    )}
                </>
            )}

            <ConfirmDialog
                open={!!promotingUser}
                tone="warning"
                title={t('users.promoteDialogTitle', { name: promotingUser?.name ?? promotingUser?.email ?? '' })}
                description={t('users.promoteDialogBody')}
                confirmLabel={t('users.promoteConfirmButton')}
                isLoading={isActing}
                onConfirm={handlePromoteConfirm}
                onClose={() => setPromotingUser(null)}
            />

            <ConfirmDialog
                open={!!deletingUser}
                title={t('users.deleteDialogTitle', { name: deletingUser?.name ?? deletingUser?.email ?? '' })}
                description={t('users.deleteDialogBody')}
                confirmLabel={t('users.deleteConfirmButton')}
                isLoading={isActing}
                onConfirm={handleDeleteConfirm}
                onClose={() => setDeletingUser(null)}
            />

            <UserDialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                onSubmit={handleSubmit}
                user={editingUser}
            />
        </>
    );
}
