import { Badge, Box, Flex, Stack, Table, Text, chakra, useBreakpointValue } from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { MdEdit, MdDeleteOutline, MdList, MdSearch, MdSearchOff, MdTableChart } from "react-icons/md";
import { HeaderActionOverlay, toaster } from "@/components/ui";
import { type CardAction, CardActions, ConfirmDialog, EmptyState, ErrorState, LoadingState, SearchBar, TablePagination } from "@/components/common";
import { PageActions, CreateAction } from "@/components/layout";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
import {
    type SharingBrand,
    type StandardResponse,
    getStandards,
    getAllStandards,
    deleteStandard,
    StandardDialog,
    RenameStandardDialog,
    PmsGrid,
} from "@/features/standards";
import { useLanguage } from "@/i18n";
import { density } from "@/theme/density";

const PAGE_SIZE = 12;

interface Props {
    /** Os padrões de uma marca, com criação. Sem ele, os de todas as marcas, lidos do endpoint de lista. */
    brandId?: string;
    /** O controle de filtro da própria página: fica entre busca e criar na barra. */
    filter?: React.ReactNode;
}

// O endpoint entre marcas não traz compartilhamento, então só a lista da própria marca é registro completo.
interface ListedStandard {
    id: string;
    brand_id: string;
    name: string;
    brand_name?: string;
    shared_with?: SharingBrand[];
}

function isFull(row: ListedStandard): row is StandardResponse {
    return row.shared_with !== undefined;
}

function sharedNames(standard: { shared_with?: SharingBrand[] }): string {
    return (standard.shared_with ?? []).map((b) => b.brand_name).join(", ");
}

export function StandardsSection({ brandId, filter }: Props) {
    const { t } = useLanguage();
    const isTable = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false;

    const [standards, setStandards] = useState<ListedStandard[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);

    const [createOpen, setCreateOpen] = useState(false);
    const [renamingStandard, setRenamingStandard] = useState<StandardResponse | null>(null);
    const [pmsStandard, setPmsStandard] = useState<StandardResponse | null>(null);
    const [deletingStandard, setDeletingStandard] = useState<ListedStandard | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    // Uma troca de marca ou um refetch por SSE pode resolver fora de ordem; só a requisição mais nova pode assentar.
    const requestSeq = useRef(0);
    const load = useCallback(async () => {
        const mine = ++requestSeq.current;
        try {
            const fresh: ListedStandard[] = brandId ? await getStandards(brandId) : await getAllStandards();
            if (mine !== requestSeq.current) return;
            setStandards(fresh);
            setError(null);
        } catch {
            if (mine !== requestSeq.current) return;
            setError(t('standards.loadError'));
        } finally {
            if (mine === requestSeq.current) setIsLoading(false);
        }
    }, [brandId, t]);

    useEffect(() => {
        setIsLoading(true);
        setStandards([]);
        setPage(1);
        void load();
    }, [load]);

    // Sem cache offline aqui, então um refetch ao vivo é o único jeito de pegar renomear, desvincular
    // ou compartilhar feito em outro lugar.
    useEntitySync(SSE_ENTITIES.standards, () => {
        void load();
    });

    const handleCreated = useCallback((created: StandardResponse) => {
        setStandards((prev) => [...prev, created]);
        setCreateOpen(false);
    }, []);

    const handleRenamed = useCallback((updated: StandardResponse) => {
        setStandards((prev) => prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)));
        setRenamingStandard(null);
    }, []);

    // O grid fica aberto ao desvincular e lê este mesmo estado, então atualizá-lo mostra o
    // shared_with vazio sem segunda busca.
    const handleDetached = useCallback((updated: StandardResponse) => {
        setStandards((prev) => prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)));
        setPmsStandard(updated);
    }, []);

    // Os diálogos precisam da lista de compartilhamento, que as linhas entre marcas não têm: busca a da própria marca.
    const resolve = async (row: ListedStandard): Promise<StandardResponse | null> => {
        if (isFull(row)) return row;
        let found: StandardResponse | null = null;
        try {
            found = (await getStandards(row.brand_id)).find((s) => s.id === row.id) ?? null;
        } catch {
            found = null;
        }
        if (!found) {
            toaster.create({ title: t('standards.loadError'), type: "error", duration: 4000, closable: true });
        }
        return found;
    };
    const openPms = async (row: ListedStandard) => {
        const full = await resolve(row);
        if (full) setPmsStandard(full);
    };
    const openRename = async (row: ListedStandard) => {
        const full = await resolve(row);
        if (full) setRenamingStandard(full);
    };

    const handleDeleteConfirm = async () => {
        if (!deletingStandard) return;
        const id = deletingStandard.id;
        setIsDeleting(true);
        try {
            await deleteStandard(id);
            setStandards((prev) => prev.filter((s) => s.id !== id));
            setDeletingStandard(null);
            toaster.create({
                title: t('standards.removedToast'),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch {
            setDeletingStandard(null);
            toaster.create({
                title: t('standards.removeErrorToast'),
                description: t('standards.removeErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setIsDeleting(false);
        }
    };

    const term = search.trim().toLowerCase();
    const filtered = term
        ? standards.filter((s) => s.name.toLowerCase().includes(term) || (s.brand_name ?? "").toLowerCase().includes(term))
        : standards;
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    // Uma exclusão ou sincronização pode esvaziar a última página sob quem lê.
    const currentPage = Math.min(page, totalPages);
    const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    const openCreate = () => setCreateOpen(true);
    const clearSearch = () => { setSearch(""); setPage(1); };

    const menuActions = (row: ListedStandard): CardAction[] => [
        { key: 'pms', label: t('standards.pmsAction'), icon: <MdTableChart />, onSelect: () => void openPms(row) },
        { key: 'rename', label: t('standards.renameTitle'), icon: <MdEdit />, onSelect: () => void openRename(row) },
        { key: 'delete', label: t('standards.deleteAria'), icon: <MdDeleteOutline />, destructive: true, onSelect: () => setDeletingStandard(row) },
    ];
    // A linha abre o padrão; o menu não pode.
    const menu = (row: ListedStandard) => (
        <Box onClick={(e) => e.stopPropagation()}>
            <CardActions actions={menuActions(row)} />
        </Box>
    );
    const sharedBadge = (row: ListedStandard) => (row.shared_with?.length ?? 0) > 0 && (
        <Badge
            maxW="full"
            bg="primaryContainer"
            color="onPrimaryContainer"
            borderRadius="full"
            px={2}
            textStyle="label"
        >
            <Text as="span" lineClamp={1}>
                {t('standards.sharedBadge', { brands: sharedNames(row) })}
            </Text>
        </Badge>
    );

    const empty = standards.length === 0 ? (
        <EmptyState
            icon={MdList}
            title={brandId ? t('standards.empty') : t('standardsPage.emptyAll')}
            action={brandId ? { label: t('standards.addButton'), onClick: openCreate } : undefined}
        />
    ) : (
        <EmptyState
            icon={MdSearchOff}
            title={t('searchBar.noResults')}
            description={t('searchBar.noResultsHint')}
            action={{ label: t('searchBar.clear'), onClick: clearSearch }}
        />
    );

    return (
        <>
            <PageActions>
                <HeaderActionOverlay icon={<MdSearch />} label={t('standardsPage.searchPlaceholder')} closeLabel={t('common.close')}>
                    <Box minW={{ md: "280px" }} w={{ base: "full", md: "auto" }}>
                        <SearchBar
                            value={search}
                            placeholder={t('standardsPage.searchPlaceholder')}
                            onChange={(val) => { setSearch(val); setPage(1); }}
                        />
                    </Box>
                </HeaderActionOverlay>
                {filter}
                {brandId && <CreateAction label={t('standards.addButton')} onClick={openCreate} />}
            </PageActions>

            {isLoading ? (
                <LoadingState rows={brandId ? 3 : 5} rowHeight={density.row} columns={["1fr", "80px"]} />
            ) : error ? (
                <ErrorState message={error} onRetry={load} />
            ) : filtered.length === 0 ? (
                empty
            ) : isTable ? (
                <Box bg="surface" border="1px solid" borderColor="border" borderRadius="surface" overflowX="auto">
                    <Table.Root>
                        <Table.Header>
                            <Table.Row bg="surfaceContainer.low">
                                <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted">{t('standards.columnName')}</Table.ColumnHeader>
                                <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted">
                                    {brandId ? t('standards.columnSharing') : t('standards.columnBrand')}
                                </Table.ColumnHeader>
                                <Table.ColumnHeader w="56px"><Box srOnly>{t('common.moreActions')}</Box></Table.ColumnHeader>
                            </Table.Row>
                        </Table.Header>
                        <Table.Body>
                            {paginated.map((row) => (
                                <Table.Row key={row.id} cursor="pointer" _hover={{ bg: "surfaceContainer.low" }} onClick={() => void openPms(row)}>
                                    <Table.Cell px={4} py={2}>
                                        {/* O controle real: uma linha de tabela não recebe foco, então o nome leva o teclado. */}
                                        <chakra.button
                                            type="button"
                                            textAlign="start"
                                            color="text"
                                            fontWeight="medium"
                                            cursor="pointer"
                                            _hover={{ color: "primary" }}
                                            onClick={(e) => { e.stopPropagation(); void openPms(row); }}
                                        >
                                            {row.name}
                                        </chakra.button>
                                    </Table.Cell>
                                    <Table.Cell px={4} py={2} maxW="320px">
                                        {brandId ? sharedBadge(row) : <Text color="muted" truncate>{row.brand_name}</Text>}
                                    </Table.Cell>
                                    <Table.Cell px={1} py={2}>{menu(row)}</Table.Cell>
                                </Table.Row>
                            ))}
                        </Table.Body>
                    </Table.Root>
                </Box>
            ) : (
                <Stack as="ul" listStyleType="none" gap={0} bg="surface" border="1px solid" borderColor="border" borderRadius="surface" overflow="hidden">
                    {paginated.map((row) => (
                        <Flex as="li" key={row.id} align="center" gap={3} ps={3} pe={1} py={2}
                            _notFirst={{ borderTop: "1px solid", borderColor: "border" }}>
                            <chakra.button
                                type="button"
                                display="flex"
                                flexDirection="column"
                                alignItems="flex-start"
                                gap={1}
                                flex="1"
                                minW={0}
                                minH={density.row}
                                justifyContent="center"
                                textAlign="start"
                                cursor="pointer"
                                onClick={() => void openPms(row)}
                            >
                                <Text as="span" textStyle="body" fontWeight="medium" color="text" lineClamp={2}>{row.name}</Text>
                                {brandId ? sharedBadge(row) : (
                                    <Text as="span" textStyle="bodySm" color="muted" maxW="full" truncate>{row.brand_name}</Text>
                                )}
                            </chakra.button>
                            {menu(row)}
                        </Flex>
                    ))}
                </Stack>
            )}

            {!isLoading && !error && filtered.length > 0 && (
                <TablePagination
                    page={currentPage}
                    totalPages={totalPages}
                    totalRecords={filtered.length}
                    pageSize={PAGE_SIZE}
                    onPageChange={setPage}
                />
            )}

            {brandId && (
                <StandardDialog
                    open={createOpen}
                    brandId={brandId}
                    onClose={() => setCreateOpen(false)}
                    onCreated={handleCreated}
                />
            )}

            <ConfirmDialog
                open={!!deletingStandard}
                title={t('standards.deleteDialogTitle', { name: deletingStandard?.name ?? '' })}
                description={t('standards.deleteDialogBody')}
                confirmLabel={t('standards.confirmButton')}
                isLoading={isDeleting}
                onConfirm={handleDeleteConfirm}
                onClose={() => setDeletingStandard(null)}
            />

            <RenameStandardDialog
                standard={renamingStandard}
                onClose={() => setRenamingStandard(null)}
                onRenamed={handleRenamed}
            />

            <PmsGrid
                standard={pmsStandard}
                onClose={() => setPmsStandard(null)}
                onDetached={handleDetached}
            />
        </>
    );
}
