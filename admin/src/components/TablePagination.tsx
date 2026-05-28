import { Flex, Text, HStack, IconButton } from "@chakra-ui/react";
import { LuChevronLeft, LuChevronRight } from "react-icons/lu";

interface TablePaginationProps {
    page: number;
    totalPages: number;
    totalRecords: number;
    pageSize: number;
    onPageChange: (page: number) => void;
}

export function TablePagination({ page, totalPages, totalRecords, pageSize, onPageChange }: TablePaginationProps) {
    const from = totalRecords === 0 ? 0 : (page - 1) * pageSize + 1;
    const to = Math.min(page * pageSize, totalRecords);

    return (
        <Flex justify="space-between" align="center" mt={4} display={{ base: "none", md: "flex"}}>
            <Text fontSize="sm" color="muted">
                Mostrando {from}–{to} de {totalRecords} registros
            </Text>
            <HStack gap={1}>
                <IconButton
                    size="sm" variant="ghost" color="muted" borderRadius="full"
                    aria-label="Anterior" disabled={page === 1}
                    onClick={() => onPageChange(page - 1)}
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
                    onClick={() => onPageChange(page + 1)}
                    _hover={{ bg: "pasture.50", color: "pasture.700" }}
                >
                    <LuChevronRight />
                </IconButton>
            </HStack>
        </Flex>
    );
}
