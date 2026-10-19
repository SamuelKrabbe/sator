import { Flex, Text, HStack, IconButton } from "@chakra-ui/react";
import { MdChevronLeft, MdChevronRight } from "react-icons/md";
import { useLanguage } from "@/i18n";
import { touchTarget } from "@/theme/density";

interface TablePaginationProps {
    page: number;
    totalPages: number;
    totalRecords: number;
    pageSize: number;
    onPageChange: (page: number) => void;
}

export function TablePagination({ page, totalPages, totalRecords, pageSize, onPageChange }: TablePaginationProps) {
    const { t } = useLanguage();
    const from = totalRecords === 0 ? 0 : (page - 1) * pageSize + 1;
    const to = Math.min(page * pageSize, totalRecords);

    return (
        <Flex
            direction={{ base: "column", sm: "row" }}
            justify="space-between"
            align={{ base: "flex-start", sm: "center" }}
            gap={2}
            mt={4}
        >
            <Text textStyle="body" color="muted">
                {t('pagination.showing', { from, to, total: totalRecords })}
            </Text>
            <HStack gap={1} flexShrink={0} alignSelf={{ base: "flex-end", sm: "auto" }}>
                <IconButton
                    size="sm" {...touchTarget("sm")} variant="ghost" color="muted" borderRadius="full"
                    aria-label={t('pagination.previous')} disabled={page === 1}
                    onClick={() => onPageChange(page - 1)}
                    _hover={{ bg: "surfaceContainer.high", color: "primary" }}
                >
                    <MdChevronLeft />
                </IconButton>
                <Text textStyle="body" color="text" px={2}>
                    {page} / {totalPages}
                </Text>
                <IconButton
                    size="sm" {...touchTarget("sm")} variant="ghost" color="muted" borderRadius="full"
                    aria-label={t('pagination.next')} disabled={page === totalPages}
                    onClick={() => onPageChange(page + 1)}
                    _hover={{ bg: "surfaceContainer.high", color: "primary" }}
                >
                    <MdChevronRight />
                </IconButton>
            </HStack>
        </Flex>
    );
}
