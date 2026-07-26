import {
    Box,
    Flex,
    Text,
    Button,
    HStack,
    Table,
    IconButton,
    Heading,
    Stack,
    Card,
    Badge,
} from "@chakra-ui/react";
import { useState } from "react";
import { LuTrash2, LuPencil } from "react-icons/lu";
import { MdAdd, MdOutlineListAlt } from "react-icons/md";
import { ErrorState, LoadingSpinner, SearchBar, TablePagination } from "@/components/common";
import { toaster } from "@/components/ui";
import {
  type CultivarResponse,
  useCultivars,
  CultivarDialog,
  CultivarDetailsDrawer
} from "@/features/cultivars";
import { useLanguage } from "@/i18n";

const PAGE_SIZE = 10;

export function CultivarsTable() {
    const { cultivars, isLoading, error, refetch, create, update, remove } = useCultivars();
    const { t } = useLanguage();
    const [cultivarDetails, setCultivarDetails] = useState<CultivarResponse | null>(null);
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingCultivar, setEditingCultivar] = useState<CultivarResponse | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const filtered: CultivarResponse[] = cultivars.filter((c) =>
        c.name?.toLowerCase().includes(search.toLowerCase())
    );

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const handleSubmit = async (data: { name: string; pms_podium: string; pms_golden: string; is_brs: boolean }) => {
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

    if (isLoading) return <LoadingSpinner />;
    if (error) {
        return (
            <Box flex="1" minH="100vh" bg="bg">
                <Box px={{ base: 4, md: 8 }} py={{ base: 5, md: 8 }}>
                    <ErrorState message={t('cultivars.loadError')} onRetry={refetch} />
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
                        {t('cultivars.pageTitle')}
                      </Heading>
                    </Flex>

                    {/* Search + Add */}
                    <Flex align="center" gap={2} mb={6}>
                        <Box flex="1" minW={0}>
                            <SearchBar
                                value={search}
                                placeholder={t('cultivars.searchPlaceholder')}
                                onChange={(val) => { setSearch(val); setPage(1); }}
                            />
                        </Box>
                        <Button
                            bg="primary"
                            color={{ _light: "white", _dark: "gray.900" }}
                            size="md"
                            fontWeight="600"
                            flexShrink={0}
                            _hover={{ bg: "primaryHover" }}
                            onClick={handleAdd}
                        >
                            <MdAdd />
                            <Box as="span" display={{ base: "none", sm: "inline" }}>
                                {t('cultivars.addButton')}
                            </Box>
                        </Button>
                    </Flex>

                    {/* Mobile cards */}
                    <Box display={{ base: "block", md: "none" }}>
                        <Stack gap={2}>
                            {paginated.map((cultivar) => (
                                <Card.Root
                                    key={cultivar.id}
                                    role="button"
                                    tabIndex={0}
                                    borderRadius="lg"
                                    bg="surface"
                                    border="1px solid"
                                    borderColor="border"
                                    cursor="pointer"
                                    transition="all 0.15s ease"
                                    _hover={{ borderColor: "pasture.300", boxShadow: "sm" }}
                                    _active={{ transform: "scale(0.98)", bg: "border" }}
                                    onClick={() => setCultivarDetails(cultivar)}
                                >
                                    <Card.Body p={3}>
                                        <Stack gap={2}>
                                            {/* Title row */}
                                            <Stack direction="row" justify="space-between" alignItems="center">
                                                <Text fontSize="sm" fontWeight="semibold" color={{ _light: "pasture.800", _dark: "pasture.200" }} translate="no">
                                                    {cultivar.name}
                                                </Text>

                                                <HStack gap={1} flexShrink={0}>
                                                    <IconButton
                                                        size="xs" variant="ghost" color="muted"
                                                        borderRadius="md" aria-label={t('cultivars.editAria')}
                                                        _hover={{ color: { _light: "pasture.700", _dark: "pasture.300" }, bg: { _light: "pasture.50", _dark: "pasture.900" } }}
                                                        onClick={(e) => { e.stopPropagation(); handleEdit(cultivar); }}
                                                    >
                                                        <LuPencil />
                                                    </IconButton>
                                                    <Button
                                                        size="xs"
                                                        variant="ghost"
                                                        borderRadius="md"
                                                        px={2}
                                                        fontWeight="500"
                                                        color={deletingId === cultivar.id ? "white" : "muted"}
                                                        bg={deletingId === cultivar.id ? "red.500" : "transparent"}
                                                        _hover={{
                                                            color: deletingId === cultivar.id ? "white" : { _light: "red.500", _dark: "red.400" },
                                                            bg: deletingId === cultivar.id ? "red.600" : { _light: "red.50", _dark: "red.900" },
                                                        }}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleDeleteClick(cultivar.id);
                                                        }}
                                                        onBlur={() => setDeletingId(null)}
                                                    >
                                                        {deletingId === cultivar.id ? t('cultivars.confirmButton') : <LuTrash2 />}
                                                    </Button>
                                                </HStack>
                                            </Stack>

                                            {/* Stats */}
                                            <Stack direction="row" gap={3}>
                                                <Box flex={1} bg={{ _light: "pasture.50", _dark: "pasture.900" }} p={2} borderRadius="md">
                                                    <Text fontSize="xs" color={{ _light: "pasture.700", _dark: "pasture.300" }} mb={0.5} translate="no">
                                                        {t('cultivars.columnPmsPodium')}
                                                    </Text>
                                                    <Text fontSize="sm" fontWeight="bold" color={{ _light: "pasture.800", _dark: "pasture.200" }}>
                                                        {cultivar.pms_podium}
                                                    </Text>
                                                </Box>
                                                <Box flex={1} bg="border" p={2} borderRadius="md">
                                                    <Text fontSize="xs" color="muted" mb={0.5} translate="no">
                                                        {t('cultivars.columnPmsGolden')}
                                                    </Text>
                                                    <Text fontSize="sm" fontWeight="bold" color="text">
                                                        {cultivar.pms_golden}
                                                    </Text>
                                                </Box>
                                            </Stack>

                                            {/* Details affordance */}
                                            <Stack direction="row" justify="flex-end" align="center" gap={1} color={{ _light: "pasture.600", _dark: "pasture.400" }}>
                                                <MdOutlineListAlt size={14} />
                                                <Text fontSize="xs" fontWeight="600">
                                                    {t('cultivars.detailsButton')}
                                                </Text>
                                            </Stack>
                                        </Stack>
                                    </Card.Body>
                                </Card.Root>
                            ))}

                            {paginated.length === 0 && (
                                <Flex direction="column" align="center" gap={2} py={12}>
                                    <Box color={{ _light: "pasture.300", _dark: "pasture.700" }} fontSize="28px"><MdOutlineListAlt /></Box>
                                    <Text color="muted" fontSize="sm">{t('cultivars.emptyState')}</Text>
                                </Flex>
                            )}
                        </Stack>
                    </Box>

                    {/* Table */}
                    <Box
                        display={{ base: "none", md: "block" }} 
                        bg="surface" borderRadius="2xl" border="1px solid"
                        borderColor="border" shadow="sm" overflow="auto"
                    >
                        <Table.Root minW="600px">
                            <Table.Header>
                                <Table.Row bg={{ _light: "pasture.50", _dark: "pasture.900" }}>
                                    <Table.ColumnHeader px={6} py={4} fontSize="xs" fontWeight="700" color="muted" textTransform="uppercase" letterSpacing="wide" w="40%">{t('cultivars.columnName')}</Table.ColumnHeader>
                                    <Table.ColumnHeader px={6} py={4} fontSize="xs" fontWeight="700" color="muted" textTransform="uppercase" letterSpacing="wide" w="20%">{t('cultivars.columnPmsPodium')}</Table.ColumnHeader>
                                    <Table.ColumnHeader px={6} py={4} fontSize="xs" fontWeight="700" color="muted" textTransform="uppercase" letterSpacing="wide" w="20%">{t('cultivars.columnPmsGolden')}</Table.ColumnHeader>
                                    <Table.ColumnHeader px={6} py={4} fontSize="xs" fontWeight="700" color="muted" textTransform="uppercase" letterSpacing="wide">{t('cultivars.columnIsBrs')}</Table.ColumnHeader>
                                    <Table.ColumnHeader px={6} py={4} fontSize="xs" fontWeight="700" color="muted" textTransform="uppercase" letterSpacing="wide">{t('cultivars.columnActions')}</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {paginated.length === 0 ? (
                                    <Table.Row>
                                        <Table.Cell colSpan={5} px={6} py={12} textAlign="center">
                                            <Flex direction="column" align="center" gap={2}>
                                                <Box color={{ _light: "pasture.300", _dark: "pasture.700" }} fontSize="28px"><MdOutlineListAlt /></Box>
                                                <Text color="muted" fontSize="sm">{t('cultivars.emptyState')}</Text>
                                            </Flex>
                                        </Table.Cell>
                                    </Table.Row>
                                ) : (
                                    paginated.map((cultivar) => (
                                        <Table.Row
                                            key={cultivar.id}
                                            borderTop="1px solid" borderColor="border"
                                            _hover={{ bg: { _light: "pasture.50/40", _dark: "pasture.900/40" } }}
                                            transition="background 0.15s"
                                        >
                                            <Table.Cell px={6} py={4} fontSize="sm" fontWeight="500" color="text">
                                                {cultivar.name}
                                            </Table.Cell>
                                            <Table.Cell px={6} py={4} fontSize="sm" color="muted">
                                                {cultivar.pms_podium}
                                            </Table.Cell>
                                            <Table.Cell px={6} py={4} fontSize="sm" color="muted">
                                                {cultivar.pms_golden}
                                            </Table.Cell>
                                            <Table.Cell px={6} py={4}>
                                                {cultivar.is_brs ? (
                                                    <Badge
                                                        bg={{ _light: "pasture.50", _dark: "pasture.900" }}
                                                        color={{ _light: "pasture.700", _dark: "pasture.300" }}
                                                        borderRadius="full"
                                                        px={2}
                                                        fontWeight="600"
                                                    >
                                                        {t('cultivars.columnIsBrs')}
                                                    </Badge>
                                                ) : (
                                                    <Text fontSize="sm" color="muted">—</Text>
                                                )}
                                            </Table.Cell>
                                            <Table.Cell px={6} py={4}>
                                                <HStack gap={1}>
                                                    <Button
                                                        size="xs" variant="outline"
                                                        borderColor={{ _light: "pasture.200", _dark: "pasture.700" }} color={{ _light: "pasture.700", _dark: "pasture.300" }}
                                                        borderRadius="full" px={2} fontWeight="600"
                                                        _hover={{ bg: { _light: "pasture.50", _dark: "pasture.900" } }}
                                                        onClick={() => setCultivarDetails(cultivar)}
                                                    >
                                                        <MdOutlineListAlt />
                                                        <Box as="span" display={{ base: "inline", md: "inline" }}>
                                                            {t('cultivars.detailsButton')}
                                                        </Box>
                                                    </Button>
                                                    <IconButton
                                                        size="xs" variant="ghost" color="muted"
                                                        borderRadius="md" aria-label={t('cultivars.editAria')}
                                                        _hover={{ color: { _light: "pasture.700", _dark: "pasture.300" }, bg: { _light: "pasture.50", _dark: "pasture.900" } }}
                                                        onClick={() => handleEdit(cultivar)}
                                                    >
                                                        <LuPencil />
                                                    </IconButton>
                                                    <Button
                                                        size="xs"
                                                        variant="ghost"
                                                        borderRadius="md"
                                                        px={2}
                                                        fontWeight="500"
                                                        color={deletingId === cultivar.id ? "white" : "muted"}
                                                        bg={deletingId === cultivar.id ? "red.500" : "transparent"}
                                                        _hover={{
                                                            color: deletingId === cultivar.id ? "white" : { _light: "red.500", _dark: "red.400" },
                                                            bg: deletingId === cultivar.id ? "red.600" : { _light: "red.50", _dark: "red.900" },
                                                        }}
                                                        onClick={() => handleDeleteClick(cultivar.id)}
                                                        onBlur={() => setDeletingId(null)}
                                                    >
                                                        {deletingId === cultivar.id ? t('cultivars.confirmButton') : <LuTrash2 />}
                                                    </Button>
                                                </HStack>
                                            </Table.Cell>
                                        </Table.Row>
                                    ))
                                )}
                            </Table.Body>
                        </Table.Root>
                    </Box>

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
