import {
    Box,
    Text,
    Button,
    HStack,
    Table,
    IconButton,
    Stack,
    Card,
    Badge,
} from "@chakra-ui/react";
import { useMemo, useState } from "react";
import { MdDeleteOutline, MdEdit, MdAdd, MdList, MdSearch, MdFilterList } from "react-icons/md";
import { EmptyState, ErrorState, LoadingState, SearchBar, TablePagination } from "@/components/common";
import { AppSelect, HeaderActionOverlay, toaster } from "@/components/ui";
import { usePageHeader, PageActions } from "@/components/layout";
import {
  type CultivarResponse,
  useCultivars,
  CultivarDialog,
  type CultivarSubmitData,
  CultivarDetailsDrawer
} from "@/features/cultivars";
import { useLanguage } from "@/i18n";
import { density } from "@/theme/density";

const PAGE_SIZE = 10;

export function CultivarsTable() {
    usePageHeader('pageTitles.cultivars');
    const { cultivars, species, isLoading, error, refetch, create, update, remove } = useCultivars();
    const { t } = useLanguage();
    const [cultivarDetails, setCultivarDetails] = useState<CultivarResponse | null>(null);
    const [search, setSearch] = useState("");
    const [genus, setGenus] = useState("");
    const [page, setPage] = useState(1);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingCultivar, setEditingCultivar] = useState<CultivarResponse | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    // The API states the display genus per species; never split the binomial
    // here. Urochloa brizantha's genus is "Brachiaria", which no string
    // operation on the stored value can produce.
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
    const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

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
        } catch {
            toaster.create({
                title: editingCultivar ? t('cultivars.updateErrorToast') : t('cultivars.addErrorToast'),
                description: t('cultivars.saveErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        }
    };

    const handleAdd = () => { setEditingCultivar(null); setDialogOpen(true); };
    const handleEdit = (cultivar: CultivarResponse) => { setEditingCultivar(cultivar); setDialogOpen(true); };

    const handleDeleteClick = async (id: string) => {
        if (deletingId === id) {
            const cultivar = cultivars.find((c) => c.id === id);
            try {
                await remove(id);
                setDeletingId(null);
                toaster.create({
                    title: t('cultivars.removedToast'),
                    description: t('cultivars.removedDescription', { name: cultivar?.name ?? "" }),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            } catch {
                setDeletingId(null);
                toaster.create({
                    title: t('cultivars.removeErrorToast'),
                    description: t('cultivars.removeErrorDescription'),
                    type: "error",
                    duration: 4000,
                    closable: true,
                });
            }
        } else {
            setDeletingId(id);
        }
    };

    if (isLoading) {
        return (
            <Box flex="1" minH="full" bg="bg">
                <Box px={{ base: 4, md: 8 }} py={{ base: 4, md: 8 }}>
                    <LoadingState rows={5} rowHeight={density.row} columns={["40%", "1fr", "1fr"]} />
                </Box>
            </Box>
        );
    }
    if (error) {
        return (
            <Box flex="1" minH="full" bg="bg">
                <Box px={{ base: 4, md: 8 }} py={{ base: 4, md: 8 }}>
                    <ErrorState message={t('cultivars.loadError')} onRetry={refetch} />
                </Box>
            </Box>
        );
    }

    return (
        <>
            <Box flex="1" minH="full" bg="bg">
                <Box px={{ base: 4, md: 8 }} py={{ base: 4, md: 8 }}>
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
                                minW={{ md: "180px" }}
                                label={t('cultivars.genusFilterLabel')}
                                placeholder={t('cultivars.genusFilterAll')}
                                emptyOptionLabel={t('cultivars.genusFilterAll')}
                                value={genus}
                                onValueChange={(value) => { setGenus(value); setPage(1); }}
                                options={genusOptions.map((g) => ({ label: g, value: g }))}
                            />
                        </HeaderActionOverlay>
                        <Button
                            bg="primary"
                            color="onPrimary"
                            size="md"
                            textStyle="label"
                            flexShrink={0}
                            _hover={{ bg: "primaryHover" }}
                            onClick={handleAdd}
                        >
                            <MdAdd />
                            <Box as="span" display={{ base: "none", md: "inline" }}>
                                {t('cultivars.addButton')}
                            </Box>
                        </Button>
                    </PageActions>

                    {paginated.length === 0 ? (
                        <EmptyState icon={MdList} title={t('cultivars.emptyState')} />
                    ) : (
                        <>
                            {/* Mobile cards */}
                            <Box display={{ base: "block", md: "none" }}>
                                <Stack gap={2}>
                                    {paginated.map((cultivar) => (
                                        <Card.Root
                                            key={cultivar.id}
                                            role="button"
                                            tabIndex={0}
                                            borderRadius="control"
                                            bg="surface"
                                            border="1px solid"
                                            borderColor="border"
                                            cursor="pointer"
                                            transition="all 0.15s ease"
                                            _hover={{ borderColor: "primary", boxShadow: "sm" }}
                                            _active={{ transform: "scale(0.98)", bg: "border" }}
                                            onClick={() => setCultivarDetails(cultivar)}
                                        >
                                            <Card.Body p={3}>
                                                <Stack direction="row" justify="space-between" alignItems="center" gap={2}>
                                                    <Stack direction="row" align="center" gap={2} minW={0} color="primary">
                                                        <MdList size={14} style={{ flexShrink: 0 }} />
                                                        <Stack gap={0} minW={0}>
                                                            <Text textStyle="body" color="primary" translate="no" truncate>
                                                                {cultivar.name}
                                                            </Text>
                                                            {cultivar.species_label && (
                                                                <Text textStyle="bodySm" color="muted" translate="no" truncate>
                                                                    {cultivar.species_label} ({cultivar.species})
                                                                </Text>
                                                            )}
                                                        </Stack>
                                                    </Stack>

                                                    <HStack gap={1} flexShrink={0}>
                                                        <IconButton
                                                            size="xs" variant="ghost" color="muted"
                                                            borderRadius="control" aria-label={t('cultivars.editAria')}
                                                            _hover={{ color: "onPrimaryContainer", bg: "primaryContainer" }}
                                                            onClick={(e) => { e.stopPropagation(); handleEdit(cultivar); }}
                                                        >
                                                            <MdEdit />
                                                        </IconButton>
                                                        <Button
                                                            size="xs"
                                                            variant="ghost"
                                                            borderRadius="control"
                                                            px={2}
                                                            textStyle="label"
                                                            color={deletingId === cultivar.id ? "onDanger" : "muted"}
                                                            bg={deletingId === cultivar.id ? "danger" : "transparent"}
                                                            _hover={{
                                                                color: deletingId === cultivar.id ? "onDanger" : "danger",
                                                                bg: deletingId === cultivar.id ? "danger.hover" : "dangerContainer",
                                                            }}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleDeleteClick(cultivar.id);
                                                            }}
                                                            onBlur={() => setDeletingId(null)}
                                                        >
                                                            {deletingId === cultivar.id ? t('cultivars.confirmButton') : <MdDeleteOutline />}
                                                        </Button>
                                                    </HStack>
                                                </Stack>
                                            </Card.Body>
                                        </Card.Root>
                                    ))}
                                </Stack>
                            </Box>

                            {/* Table */}
                            <Box
                                display={{ base: "none", md: "block" }}
                                bg="surface" borderRadius="surface" border="1px solid"
                                borderColor="border" shadow="sm" overflow="auto"
                            >
                                <Table.Root minW="600px">
                                    <Table.Header>
                                        <Table.Row bg="surfaceContainer.low">
                                            <Table.ColumnHeader px={6} py={4} textStyle="label" color="muted" textTransform="uppercase" w="40%">{t('cultivars.columnName')}</Table.ColumnHeader>
                                            <Table.ColumnHeader px={6} py={4} textStyle="label" color="muted" textTransform="uppercase">{t('cultivars.columnIsBrs')}</Table.ColumnHeader>
                                            <Table.ColumnHeader px={6} py={4} textStyle="label" color="muted" textTransform="uppercase">{t('cultivars.columnActions')}</Table.ColumnHeader>
                                        </Table.Row>
                                    </Table.Header>
                                    <Table.Body>
                                        {paginated.map((cultivar) => (
                                            <Table.Row
                                                key={cultivar.id}
                                                borderTop="1px solid" borderColor="border"
                                                _hover={{ bg: "primaryContainer/20" }}
                                                transition="background 0.15s"
                                            >
                                                <Table.Cell px={6} py={4}>
                                                    <Text textStyle="body" color="text">
                                                        {cultivar.name}
                                                    </Text>
                                                    {cultivar.species_label && (
                                                        <Text textStyle="bodySm" color="muted">
                                                            {cultivar.species_label} ({cultivar.species})
                                                        </Text>
                                                    )}
                                                </Table.Cell>
                                                <Table.Cell px={6} py={4}>
                                                    {cultivar.is_brs ? (
                                                        <Badge
                                                            bg="primaryContainer"
                                                            color="onPrimaryContainer"
                                                            borderRadius="full"
                                                            px={2}
                                                            textStyle="label"
                                                        >
                                                            {t('cultivars.columnIsBrs')}
                                                        </Badge>
                                                    ) : (
                                                        <Text textStyle="body" color="muted">—</Text>
                                                    )}
                                                </Table.Cell>
                                                <Table.Cell px={6} py={4}>
                                                    <HStack gap={1}>
                                                        <Button
                                                            size="xs" variant="outline"
                                                            borderColor="primary" color="primary"
                                                            borderRadius="full" px={2} textStyle="label"
                                                            _hover={{ bg: "primaryContainer" }}
                                                            onClick={() => setCultivarDetails(cultivar)}
                                                        >
                                                            <MdList />
                                                            <Box as="span" display={{ base: "inline", md: "inline" }}>
                                                                {t('cultivars.detailsButton')}
                                                            </Box>
                                                        </Button>
                                                        <IconButton
                                                            size="xs" variant="ghost" color="muted"
                                                            borderRadius="control" aria-label={t('cultivars.editAria')}
                                                            _hover={{ color: "onPrimaryContainer", bg: "primaryContainer" }}
                                                            onClick={() => handleEdit(cultivar)}
                                                        >
                                                            <MdEdit />
                                                        </IconButton>
                                                        <Button
                                                            size="xs"
                                                            variant="ghost"
                                                            borderRadius="control"
                                                            px={2}
                                                            textStyle="label"
                                                            color={deletingId === cultivar.id ? "onDanger" : "muted"}
                                                            bg={deletingId === cultivar.id ? "danger" : "transparent"}
                                                            _hover={{
                                                                color: deletingId === cultivar.id ? "onDanger" : "danger",
                                                                bg: deletingId === cultivar.id ? "danger.hover" : "dangerContainer",
                                                            }}
                                                            onClick={() => handleDeleteClick(cultivar.id)}
                                                            onBlur={() => setDeletingId(null)}
                                                        >
                                                            {deletingId === cultivar.id ? t('cultivars.confirmButton') : <MdDeleteOutline />}
                                                        </Button>
                                                    </HStack>
                                                </Table.Cell>
                                            </Table.Row>
                                        ))}
                                    </Table.Body>
                                </Table.Root>
                            </Box>
                        </>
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

            <CultivarDetailsDrawer
                cultivar={cultivarDetails}
                open={!!cultivarDetails}
                onClose={() => setCultivarDetails(null)}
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
