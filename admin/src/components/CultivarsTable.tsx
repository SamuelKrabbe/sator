import { useState } from "react";
import {
    Box,
    Flex,
    Text,
    Button,
    HStack,
    Input,
    Table,
} from "@chakra-ui/react";
import type { Cultivar } from "@/types";
import { cultivars as cultivarData } from "@/data/cultivars";
import { LuSearch } from "react-icons/lu";

const PAGE_SIZE = 10;

export default function CultivarsTable() {
    const [cultivars, setCultivars] = useState<Cultivar[]>(cultivarData);
    const [search, setSearch] = useState<string>("");
    const [page, setPage] = useState<number>(1);

    const filtered: Cultivar[] = cultivars.filter((c) =>
        c.name.toLowerCase().includes(search.toLowerCase())
    );

    const totalPages: number = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const paginated: Cultivar[] = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const handleDelete = (id: string): void => {
        setCultivars((prev) => prev.filter((c) => c.id !== id));
    };

    return (
        <Box flex="1" minH="100vh" bg="bg">
            <Box px={8} py={8}>
                {/* Search + Add */}
                <Flex justify="space-between" align="center" mb={6}>
                    <Box position="relative" w="300px">
                        <Box
                            position="absolute"
                            left={3}
                            top="50%"
                            transform="translateY(-50%)"
                            color="muted"
                            zIndex={1}
                        >
                            <LuSearch />
                        </Box>
                        <Input
                            pl={9}
                            placeholder="Buscar cultivar..."
                            value={search}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                setSearch(e.target.value);
                                setPage(1);
                            }}
                            bg="surface"
                            border="1px solid"
                            borderColor="border"
                            borderRadius="lg"
                            fontSize="sm"
                            color="text"
                            _placeholder={{ color: "muted" }}
                            _focus={{ borderColor: "primary", boxShadow: "0 0 0 1px {colors.pasture.600}" }}
                        />
                    </Box>
                    <Button
                        bg="pasture.100"
                        color="pasture.800"
                        borderRadius="full"
                        size="sm"
                        px={5}
                        fontWeight="600"
                        _hover={{ bg: "pasture.200" }}
                    >
                        Adicionar cultivar
                    </Button>
                </Flex>

                {/* Table */}
                <Box
                    bg="surface"
                    borderRadius="2xl"
                    border="1px solid"
                    borderColor="border"
                    shadow="sm"
                    overflow="hidden"
                >
                    <Table.Root>
                        <Table.Header>
                            <Table.Row bg="pasture.50">
                                <Table.ColumnHeader px={6} py={4} fontSize="sm" fontWeight="600" color="text" w="40%">
                                    Nome
                                </Table.ColumnHeader>
                                <Table.ColumnHeader px={6} py={4} fontSize="sm" fontWeight="600" color="text" w="20%">
                                    PMS Podium
                                </Table.ColumnHeader>
                                <Table.ColumnHeader px={6} py={4} fontSize="sm" fontWeight="600" color="text" w="20%">
                                    PMS Golden
                                </Table.ColumnHeader>
                                <Table.ColumnHeader px={6} py={4} fontSize="sm" fontWeight="600" color="text">
                                    Ações
                                </Table.ColumnHeader>
                            </Table.Row>
                        </Table.Header>
                        <Table.Body>
                            {paginated.length === 0 ? (
                                <Table.Row>
                                    <Table.Cell
                                        colSpan={4}
                                        px={6}
                                        py={8}
                                        textAlign="center"
                                        color="muted"
                                        fontSize="sm"
                                    >
                                        Nenhuma cultivar encontrada.
                                    </Table.Cell>
                                </Table.Row>
                            ) : (
                                paginated.map((cultivar) => (
                                    <Table.Row
                                        key={cultivar.id}
                                        borderTop="1px solid"
                                        borderColor="border"
                                        _hover={{ bg: "pasture.50" }}
                                    >
                                        <Table.Cell px={6} py={4} fontSize="sm" color="text">
                                            {cultivar.name}
                                        </Table.Cell>
                                        <Table.Cell px={6} py={4} fontSize="sm" color="muted">
                                            {cultivar.pmsPodium}
                                        </Table.Cell>
                                        <Table.Cell px={6} py={4} fontSize="sm" color="muted">
                                            {cultivar.pmsGolden}
                                        </Table.Cell>
                                        <Table.Cell px={6} py={4}>
                                            <HStack gap={3}>
                                                <Button
                                                    size="xs"
                                                    bg="pasture.100"
                                                    color="pasture.800"
                                                    borderRadius="md"
                                                    px={3}
                                                    fontWeight="600"
                                                    _hover={{ bg: "pasture.200" }}
                                                >
                                                    Editar
                                                </Button>
                                                <Button
                                                    size="xs"
                                                    variant="ghost"
                                                    color="muted"
                                                    fontWeight="500"
                                                    _hover={{ color: "danger", bg: "transparent" }}
                                                    onClick={() => handleDelete(cultivar.id)}
                                                >
                                                    Deletar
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
                        Mostrando {filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1} até{" "}
                        {Math.min(page * PAGE_SIZE, filtered.length)} de {filtered.length} registros
                    </Text>
                    <HStack gap={2}>
                        <Button
                            size="sm"
                            variant="ghost"
                            color="muted"
                            _hover={{ color: "gray.800", bg: "transparent" }}
                            disabled={page === 1}
                            onClick={() => setPage((p) => p - 1)}
                        >
                            Anterior
                        </Button>
                        <Button
                            size="sm"
                            bg="pasture.100"
                            color="pasture.800"
                            borderRadius="full"
                            px={4}
                            fontWeight="600"
                            _hover={{ bg: "pasture.200" }}
                            disabled={page === totalPages}
                            onClick={() => setPage((p) => p + 1)}
                        >
                            Próxima
                        </Button>
                    </HStack>
                </Flex>
            </Box>
        </Box>
    );
}
