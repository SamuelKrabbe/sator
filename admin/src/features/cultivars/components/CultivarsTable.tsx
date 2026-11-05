import {
    Box,
    Text,
    Badge,
    Flex,
    Link,
    Stack,
    Table,
    useBreakpointValue,
} from "@chakra-ui/react";
import { useMemo, useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { MdDeleteOutline, MdEdit, MdList, MdSearch, MdFilterList } from "react-icons/md";
import { CardActions, type CardAction, ConfirmDialog, EmptyState, ErrorState, LoadingState, SearchBar, TablePagination } from "@/components/common";
import { AppSelect, HeaderActionOverlay, toaster } from "@/components/ui";
import { usePageHeader, PageActions, CreateAction } from "@/components/layout";
import {
  type CultivarResponse,
  useCultivars,
  CultivarDialog,
  type CultivarSubmitData,
} from "@/features/cultivars";
import { useLanguage } from "@/i18n";
import { CultivarsTransfer } from "./transfer/CultivarsTransfer";
import { density } from "@/theme/density";

const PAGE_SIZE = 10;

export function CultivarsTable() {
    usePageHeader('pageTitles.cultivars');
    const { cultivars, species, isLoading, error, refetch, create, update, remove } = useCultivars();
    const { t } = useLanguage();
    const navigate = useNavigate();
    const isTable = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false;
    const [search, setSearch] = useState("");
    const [genus, setGenus] = useState("");
    const [page, setPage] = useState(1);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingCultivar, setEditingCultivar] = useState<CultivarResponse | null>(null);
    const [deletingCultivar, setDeletingCultivar] = useState<CultivarResponse | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    // A API informa o gênero de exibição; nunca divida o binômio, que não produz "Brachiaria" a
    // partir de Urochloa brizantha.
    const genusOptions = useMemo(() => {
        const set = new Set(species.map((s) => s.genus));
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [species]);

    const filtered: CultivarResponse[] = cultivars.filter((c) => {
        const matchesSearch = c.name?.toLowerCase().includes(search.toLowerCase());
        const matchesGenus = !genus || c.species_genus === genus;
        return matchesSearch && matchesGenus;
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    // Uma exclusão ou sincronização pode esvaziar a última página sob o leitor.
    const currentPage = Math.min(page, totalPages);
    const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    const handleSubmit = async (data: CultivarSubmitData) => {
        try {
            if (editingCultivar) {
                await update(editingCultivar.id, data);
                toaster.create({
                    title: t('cultivars.updatedToast'),
                    description: t('cultivars.updatedDescription', { name: data.name }),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            } else {
                await create(data);
                toaster.create({
                    title: t('cultivars.addedToast'),
                    description: t('cultivars.addedDescription', { name: data.name }),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            }
        } catch (err) {
            toaster.create({
                title: editingCultivar ? t('cultivars.updateErrorToast') : t('cultivars.addErrorToast'),
                description: t('cultivars.saveErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            throw err;
        }
    };

    const handleAdd = () => { setEditingCultivar(null); setDialogOpen(true); };
    const handleEdit = (cultivar: CultivarResponse) => { setEditingCultivar(cultivar); setDialogOpen(true); };

    const handleDeleteConfirm = async () => {
        if (!deletingCultivar) return;
        const cultivar = deletingCultivar;
        setIsDeleting(true);
        try {
            await remove(cultivar.id);
            setDeletingCultivar(null);
            toaster.create({
                title: t('cultivars.removedToast'),
                description: t('cultivars.removedDescription', { name: cultivar.name }),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch {
            setDeletingCultivar(null);
            toaster.create({
                title: t('cultivars.removeErrorToast'),
                description: t('cultivars.removeErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setIsDeleting(false);
        }
    };

    const open = (c: CultivarResponse) => navigate(`/cultivars/${c.id}`);
    const nameLink = (c: CultivarResponse) => (
        // Inline: o Link flex do Chakra anularia o clamp de duas linhas da linha no celular.
        <Link asChild display="inline" color="text" fontWeight="medium" translate="no" _hover={{ color: "primary" }}>
            <RouterLink to={`/cultivars/${c.id}`} onClick={(e) => e.stopPropagation()}>{c.name}</RouterLink>
        </Link>
    );
    const speciesLine = (c: CultivarResponse) => c.species_label ? (
        <Text textStyle="bodySm" color="muted" translate="no" truncate>
            {c.species_label} ({c.species})
        </Text>
    ) : null;
    const brsBadge = (
        <Badge bg="primaryContainer" color="onPrimaryContainer" borderRadius="full" px={2} textStyle="label" flexShrink={0}>
            {t('cultivars.columnIsBrs')}
        </Badge>
    );
    const menuActions = (c: CultivarResponse): CardAction[] => [
        { key: 'edit', label: t('cultivars.editAria'), icon: <MdEdit />, onSelect: () => handleEdit(c) },
        { key: 'delete', label: t('cultivars.deleteAria'), icon: <MdDeleteOutline />, destructive: true, onSelect: () => setDeletingCultivar(c) },
    ];
    const menu = (c: CultivarResponse) => (
        // A linha abre a cultivar; o menu não pode abrir.
        <Box onClick={(e) => e.stopPropagation()}>
            <CardActions actions={menuActions(c)} />
        </Box>
    );

    if (isLoading) {
        return (
            <Box flex="1" minH="full" bg="bg">
                <Box>
                    <LoadingState rows={5} rowHeight={density.row} columns={["40%", "1fr", "1fr"]} />
                </Box>
            </Box>
        );
    }
    if (error) {
        return (
            <Box flex="1" minH="full" bg="bg">
                <Box>
                    <ErrorState message={t('cultivars.loadError')} onRetry={refetch} />
                </Box>
            </Box>
        );
    }

    return (
        <>
            <Box flex="1" minH="full" bg="bg">
                <Box>
                    <PageActions>
                        <HeaderActionOverlay icon={<MdSearch />} label={t('cultivars.searchPlaceholder')} closeLabel={t('common.close')}>
                            <Box minW={{ md: "200px" }} w={{ base: "full", md: "auto" }}>
                                <SearchBar
                                    value={search}
                                    placeholder={t('cultivars.searchPlaceholder')}
                                    onChange={(val) => { setSearch(val); setPage(1); }}
                                />
                            </Box>
                        </HeaderActionOverlay>
                        <HeaderActionOverlay icon={<MdFilterList />} label={t('cultivars.genusFilterLabel')} closeLabel={t('common.close')}>
                            <AppSelect
                                w={{ base: "full", md: "auto" }}
                                // Com 180px "Todos os gêneros" quebrava para uma segunda linha oculta.
                                minW={{ md: "200px" }}
                                label={t('cultivars.genusFilterLabel')}
                                placeholder={t('cultivars.genusFilterAll')}
                                emptyOptionLabel={t('cultivars.genusFilterAll')}
                                value={genus}
                                onValueChange={(value) => { setGenus(value); setPage(1); }}
                                options={genusOptions.map((g) => ({ label: g, value: g }))}
                            />
                        </HeaderActionOverlay>
                        <CultivarsTransfer />
                        <CreateAction label={t('cultivars.addButton')} onClick={handleAdd} />
                    </PageActions>

                    {paginated.length === 0 ? (
                        <EmptyState icon={MdList} title={t('cultivars.emptyState')} />
                    ) : isTable ? (
                        <Box bg="surface" border="1px solid" borderColor="border" borderRadius="surface" overflowX="auto">
                            <Table.Root>
                                <Table.Header>
                                    <Table.Row bg="surfaceContainer.low">
                                        <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted" w="40%">{t('cultivars.columnName')}</Table.ColumnHeader>
                                        <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted">{t('cultivars.columnIsBrs')}</Table.ColumnHeader>
                                        <Table.ColumnHeader w="56px"><Box srOnly>{t('common.moreActions')}</Box></Table.ColumnHeader>
                                    </Table.Row>
                                </Table.Header>
                                <Table.Body>
                                    {paginated.map((cultivar) => (
                                        <Table.Row key={cultivar.id} cursor="pointer" _hover={{ bg: "surfaceContainer.low" }} onClick={() => open(cultivar)}>
                                            <Table.Cell px={4} py={2}>
                                                {nameLink(cultivar)}
                                                {speciesLine(cultivar)}
                                            </Table.Cell>
                                            <Table.Cell px={4} py={2}>
                                                {cultivar.is_brs ? brsBadge : <Text textStyle="body" color="muted">—</Text>}
                                            </Table.Cell>
                                            <Table.Cell px={1} py={2}>{menu(cultivar)}</Table.Cell>
                                        </Table.Row>
                                    ))}
                                </Table.Body>
                            </Table.Root>
                        </Box>
                    ) : (
                        <Stack as="ul" listStyleType="none" gap={0} bg="surface" border="1px solid" borderColor="border" borderRadius="surface" overflow="hidden">
                            {paginated.map((cultivar) => (
                                <Flex as="li" key={cultivar.id} align="center" gap={3} ps={3} pe={1} py={2} cursor="pointer"
                                    _notFirst={{ borderTop: "1px solid", borderColor: "border" }}
                                    onClick={() => open(cultivar)}>
                                    <Stack flex="1" gap={0} minW={0}>
                                        <Box lineClamp={2}>{nameLink(cultivar)}</Box>
                                        {speciesLine(cultivar)}
                                    </Stack>
                                    {cultivar.is_brs && brsBadge}
                                    {menu(cultivar)}
                                </Flex>
                            ))}
                        </Stack>
                    )}

                    <TablePagination
                        page={currentPage}
                        totalPages={totalPages}
                        totalRecords={filtered.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setPage}
                    />
                </Box>
            </Box>

            <ConfirmDialog
                open={!!deletingCultivar}
                title={t('cultivars.deleteDialogTitle', { name: deletingCultivar?.name ?? '' })}
                description={t('cultivars.deleteDialogBody')}
                confirmLabel={t('cultivars.confirmButton')}
                isLoading={isDeleting}
                onConfirm={handleDeleteConfirm}
                onClose={() => setDeletingCultivar(null)}
            />

            <CultivarDialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                onSubmit={handleSubmit}
                cultivar={editingCultivar}
            />
        </>
    );
}
