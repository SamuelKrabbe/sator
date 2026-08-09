import { Flex, Skeleton, Stack } from "@chakra-ui/react";
import { useLanguage } from "@/i18n";
import { density } from "@/theme/density";

export interface LoadingStateProps {
    rows?: number;
    rowHeight?: string;
    /** Column widths, so the skeleton has the geometry of the real result. */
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
                    {columns.map((width, c) => (
                        <Skeleton
                            key={c}
                            width={width}
                            height="60%"
                            borderRadius="control"
                            // The brief's floor: anything faster reads as agitation.
                            css={{ animationDuration: "1.5s" }}
                        />
                    ))}
                </Flex>
            ))}
        </Stack>
    );
}
