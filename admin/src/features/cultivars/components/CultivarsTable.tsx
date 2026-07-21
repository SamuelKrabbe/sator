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

const PAGE_SIZE = 10;

export function CultivarsTable() {
    const { cultivars, isLoading, error, refetch, create, update, remove } = useCultivars();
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

    const handleSubmit = async (data: { name: string; pms_podium: string; pms_golden: string }) => {
        try {
            if (editingCultivar) {
                await update(editingCultivar.id, data);
                toaster.create({
                    title: "Cultivar atualizada",
                    description: `${data.name} foi atualizada com sucesso.`,
                    type: "success",
                    duration: 3000,
                });
            } else {
                await create(data);
                toaster.create({
                    title: "Cultivar adicionada",
                    description: `${data.name} foi adicionada com sucesso.`,
                    type: "success",
                    duration: 3000,
                });
            }
        } catch {
            toaster.create({
                title: editingCultivar ? "Erro ao atualizar cultivar" : "Erro ao adicionar cultivar",
                description: "Não foi possível salvar a cultivar. Tente novamente.",
                type: "error",
                duration: 4000,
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
                    title: "Cultivar removida",
                    description: `${cultivar?.name ?? "Cultivar"} foi removida com sucesso.`,
                    type: "success",
                    duration: 3000,
                });
            } catch {
                setDeletingId(null);
                toaster.create({
                    title: "Erro ao remover cultivar",
                    description: "Não foi possível remover a cultivar. Tente novamente.",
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
                    <ErrorState message="Não foi possível carregar as cultivares." onRetry={refetch} />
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
                        Cultivares
                      </Heading>
                    </Flex>

                    {/* Search + Add */}
                    <Flex align="center" gap={2} mb={6}>
                        <Box flex="1" minW={0}>
                            <SearchBar
                                value={search}
                                placeholder="Buscar cultivar..."
                                onChange={(val) => { setSearch(val); setPage(1); }}
                            />
                        </Box>
                        <Button
                            bg="pasture.500"
                            color="white"
                            size="md"
                            fontWeight="600"
                            flexShrink={0}
                            _hover={{ bg: "pasture.600" }}
                            onClick={handleAdd}
                        >
                            <MdAdd />
                            <Box as="span" display={{ base: "none", sm: "inline" }}>
                                Adicionar cultivar
                            </Box>
                        </Button>
                    </Flex>

                    {/* Mobile cards */}
                    <Box display={{ base: "block", md: "none" }}>
                        <Stack gap={2}>
                            {filtered.map((cultivar) => (
                                <Card.Root
                                    key={cultivar.id}
                                    role="button"
                                    tabIndex={0}
                                    borderRadius="lg"
                                    bg="white"
                                    border="1px solid"
                                    borderColor="border"
                                    cursor="pointer"
                                    transition="all 0.15s ease"
                                    _hover={{ borderColor: "pasture.300", boxShadow: "sm" }}
                                    _active={{ transform: "scale(0.98)", bg: "gray.50" }}
                                    onClick={() => setCultivarDetails(cultivar)}
                                >
                                    <Card.Body p={3}>
                                        <Stack gap={2}>
                                            {/* Title row */}
                                            <Stack direction="row" justify="space-between" alignItems="center">
                                                <Text fontSize="sm" fontWeight="semibold" color="pasture.800" translate="no">
                                                    {cultivar.name}
                                                </Text>

                                                <HStack gap={1} flexShrink={0}>
                                                    <IconButton
                                                        size="xs" variant="ghost" color="muted"
                                                        borderRadius="md" aria-label="Editar"
                                                        _hover={{ color: "pasture.700", bg: "pasture.50" }}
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
                                                            color: deletingId === cultivar.id ? "white" : "red.500",
                                                            bg: deletingId === cultivar.id ? "red.600" : "red.50",
                                                        }}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleDeleteClick(cultivar.id);
                                                        }}
                                                        onBlur={() => setDeletingId(null)}
                                                    >
                                                        {deletingId === cultivar.id ? "Confirmar" : <LuTrash2 />}
                                                    </Button>
                                                </HStack>
                                            </Stack>

                                            {/* Stats */}
                                            <Stack direction="row" gap={3}>
                                                <Box flex={1} bg="pasture.50" p={2} borderRadius="md">
                                                    <Text fontSize="xs" color="pasture.700" mb={0.5} translate="no">
                                                        PMS Podium
                                                    </Text>
                                                    <Text fontSize="sm" fontWeight="bold" color="pasture.800">
                                                        {cultivar.pms_podium}
                                                    </Text>
                                                </Box>
                                                <Box flex={1} bg="gray.50" p={2} borderRadius="md">
                                                    <Text fontSize="xs" color="gray.700" mb={0.5} translate="no">
                                                        PMS Golden
                                                    </Text>
                                                    <Text fontSize="sm" fontWeight="bold" color="gray.800">
                                                        {cultivar.pms_golden}
                                                    </Text>
                                                </Box>
                                            </Stack>

                                            {/* Details affordance */}
                                            <Stack direction="row" justify="flex-end" align="center" gap={1} color="pasture.600">
                                                <MdOutlineListAlt size={14} />
                                                <Text fontSize="xs" fontWeight="600">
                                                    Detalhes
                                                </Text>
                                            </Stack>
                                        </Stack>
                                    </Card.Body>
                                </Card.Root>
                            ))}

                            {filtered.length === 0 && (
                                <Flex direction="column" align="center" gap={2} py={12}>
                                    <Box color="pasture.300" fontSize="28px"><MdOutlineListAlt /></Box>
                                    <Text color="muted" fontSize="sm">Nenhuma cultivar encontrada.</Text>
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
                                <Table.Row bg="pasture.50">
                                    <Table.ColumnHeader px={6} py={4} fontSize="xs" fontWeight="700" color="muted" textTransform="uppercase" letterSpacing="wide" w="40%">Nome</Table.ColumnHeader>
                                    <Table.ColumnHeader px={6} py={4} fontSize="xs" fontWeight="700" color="muted" textTransform="uppercase" letterSpacing="wide" w="20%">PMS Podium</Table.ColumnHeader>
                                    <Table.ColumnHeader px={6} py={4} fontSize="xs" fontWeight="700" color="muted" textTransform="uppercase" letterSpacing="wide" w="20%">PMS Golden</Table.ColumnHeader>
                                    <Table.ColumnHeader px={6} py={4} fontSize="xs" fontWeight="700" color="muted" textTransform="uppercase" letterSpacing="wide">Ações</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {paginated.length === 0 ? (
                                    <Table.Row>
                                        <Table.Cell colSpan={4} px={6} py={12} textAlign="center">
                                            <Flex direction="column" align="center" gap={2}>
                                                <Box color="pasture.300" fontSize="28px"><MdOutlineListAlt /></Box>
                                                <Text color="muted" fontSize="sm">Nenhuma cultivar encontrada.</Text>
                                            </Flex>
                                        </Table.Cell>
                                    </Table.Row>
                                ) : (
                                    paginated.map((cultivar) => (
                                        <Table.Row
                                            key={cultivar.id}
                                            borderTop="1px solid" borderColor="border"
                                            _hover={{ bg: "pasture.50/40" }}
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
                                                <HStack gap={1}>
                                                    <Button
                                                        size="xs" variant="outline"
                                                        borderColor="pasture.200" color="pasture.700"
                                                        borderRadius="full" px={2} fontWeight="600"
                                                        _hover={{ bg: "pasture.50" }}
                                                        onClick={() => setCultivarDetails(cultivar)}
                                                    >
                                                        <MdOutlineListAlt />
                                                        <Box as="span" display={{ base: "inline", md: "inline" }}>
                                                            Detalhes
                                                        </Box>
                                                    </Button>
                                                    <IconButton
                                                        size="xs" variant="ghost" color="muted"
                                                        borderRadius="md" aria-label="Editar"
                                                        _hover={{ color: "pasture.700", bg: "pasture.50" }}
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
                                                            color: deletingId === cultivar.id ? "white" : "red.500",
                                                            bg: deletingId === cultivar.id ? "red.600" : "red.50",
                                                        }}
                                                        onClick={() => handleDeleteClick(cultivar.id)}
                                                        onBlur={() => setDeletingId(null)}
                                                    >
                                                        {deletingId === cultivar.id ? "Confirmar" : <LuTrash2 />}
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
