import { Flex, Skeleton, Stack } from "@chakra-ui/react";
import { useLanguage } from "@/i18n";
import { density } from "@/theme/density";

export interface LoadingStateProps {
    rows?: number;
    rowHeight?: string;
    /** Larguras das colunas, para o skeleton ter a geometria do resultado real. */
    columns?: string[];
    label?: string;
}

export function LoadingState({
    rows = 5,
    rowHeight = density.row,
    columns = ["100%"],
    label,
}: LoadingStateProps) {
    const { t } = useLanguage();
    return (
        <Stack gap={2} role="status" aria-busy="true" aria-label={label ?? t("common.loading")}>
            {Array.from({ length: rows }, (_, i) => (
                <Flex key={i} data-testid="skeleton-row" height={rowHeight} align="center" gap={3}>
                    {columns.map((width, c) => {
                        // A linha é um Flex, então fr vira flex-grow, ou a coluna colapsa e o skeleton deixa de bater
                        // com a linha.
                        const fr = width.endsWith("fr") ? Number(width.slice(0, -2)) || 1 : null;
                        return (
                        <Skeleton
                            key={c}
                            flex={fr ?? undefined}
                            width={fr ? undefined : width}
                            height="60%"
                            borderRadius="control"
                            // O piso do brief: mais rápido que isso parece agitação.
                            css={{ animationDuration: "1.5s" }}
                        />
                        );
                    })}
                </Flex>
            ))}
        </Stack>
    );
}
