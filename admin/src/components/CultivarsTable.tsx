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
import type { CultivarResponse } from "@/types";
import { LuSearch, LuTrash2, LuPencil, LuChevronLeft, LuChevronRight } from "react-icons/lu";
import { MdAdd, MdOutlineListAlt } from "react-icons/md";
import { useCultivars } from "@/hooks/cultivars";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { CultivarDialog } from "@/components/CultivarDialog";
import { CultivarDetailsDrawer } from "@/components/CultivarDetailsDrawer/index";
import { toaster } from "@/components/ui/toaster";

const PAGE_SIZE = 10;

export default function CultivarsTable() {
    const { cultivars, isLoading, error, create, update, remove, refetch } = useCultivars();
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
            refetch();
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
    if (error) return <Text>Erro ao carregar cultivares.</Text>;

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
                                placeholder="Buscar cultivar..."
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
                            onClick={handleAdd}
                        >
                            <MdAdd />
                            Adicionar cultivar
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
                                                <HStack gap={2}>
                                                    <Button
                                                        size="xs" variant="outline"
                                                        borderColor="pasture.200" color="pasture.700"
                                                        borderRadius="full" px={3} fontWeight="600"
                                                        _hover={{ bg: "pasture.50" }}
                                                        onClick={() => setCultivarDetails(cultivar)}
                                                    >
                                                        Detalhes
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
