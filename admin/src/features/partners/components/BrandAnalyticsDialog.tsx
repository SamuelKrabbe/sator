import { useCallback, useEffect, useState } from "react";
import { Box, Button, CloseButton, Dialog, Flex, HStack, Stack, Table, Text, useBreakpointValue } from "@chakra-ui/react";
import { MdOutlineInsights } from "react-icons/md";
import { EmptyState, ErrorState, LoadingState } from "@/components/common";
import { getBrandLoginAnalytics, type LoginAnalyticsBreakdown, type PartnerBrand } from "@/features/partners";
import { useLanguage } from "@/i18n";

interface Props {
    brand: PartnerBrand | null;
    onClose: () => void;
}

function locationOf(row: LoginAnalyticsBreakdown): string {
    return [row.geo_city, row.geo_state, row.geo_country].filter(Boolean).join(", ") || "—";
}

export function BrandAnalyticsDialog({ brand, onClose }: Props) {
    const { t } = useLanguage();
    // Five columns need ~480px; a 390px phone leaves the dialog body 324px, so
    // the table would push the login count off-screen behind a scrollbar. One
    // branch, never a CSS display toggle — two mounted surfaces mark each
    // other aria-hidden.
    const isNarrow = useBreakpointValue({ base: true, sm: false }, { ssr: false });
    const open = !!brand;
    const brandId = brand?.id ?? null;

    const [rows, setRows] = useState<LoginAnalyticsBreakdown[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async (id: string) => {
        setIsLoading(true);
        try {
            const fresh = await getBrandLoginAnalytics(id);
            setRows(fresh);
            setError(null);
        } catch {
            setError(t('brandAnalytics.loadError'));
        } finally {
            setIsLoading(false);
        }
    }, [t]);

    useEffect(() => {
        if (!brandId) return;
        void load(brandId);
    }, [brandId, load]);

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Dialog.Backdrop />
            <Dialog.Positioner>
                <Dialog.Content maxW="640px">
                    <Dialog.Header>
                        <Dialog.Title>{brand?.name}</Dialog.Title>
                    </Dialog.Header>
                    <Dialog.Body>
                        <Text textStyle="bodySm" color="muted" mb={3}>
                            {t('brandAnalytics.cityApproximate')}
                        </Text>

                        {isLoading ? (
                            <LoadingState columns={["1fr", "1fr", "1fr", "2fr", "1fr"]} />
                        ) : error ? (
                            <ErrorState message={error} onRetry={() => brandId && load(brandId)} />
                        ) : rows.length === 0 ? (
                            <EmptyState icon={MdOutlineInsights} title={t('brandAnalytics.empty')} />
                        ) : isNarrow ? (
                            <Stack gap={2}>
                                {rows.map((row, i) => (
                                    <Flex
                                        key={i}
                                        borderRadius="surface"
                                        borderWidth="1px"
                                        borderColor="border"
                                        px={3}
                                        py={2}
                                        gap={3}
                                        align="center"
                                        justify="space-between"
                                    >
                                        <Box minW={0}>
                                            <HStack gap={1}>
                                                <Text textStyle="body" color="text" truncate>
                                                    {row.browser || "—"}
                                                </Text>
                                                {/* A dash here would read as a dangling suffix on the
                                                    browser name, so an unknown OS/device says nothing. */}
                                                {[row.os, row.device_type].filter(Boolean).length > 0 && (
                                                    <Text textStyle="bodySm" color="muted" truncate>
                                                        {[row.os, row.device_type].filter(Boolean).join(" · ")}
                                                    </Text>
                                                )}
                                            </HStack>
                                            <Text textStyle="bodySm" color="muted" truncate>
                                                {locationOf(row)}
                                            </Text>
                                        </Box>
                                        {/* The table's column header carries this
                                            meaning at wider widths; stacked, the
                                            number has to name itself. */}
                                        <Box textAlign="end" flexShrink={0}>
                                            <Text textStyle="metric" color="text">
                                                {row.event_count}
                                            </Text>
                                            <Text textStyle="label" color="muted">
                                                {t('brandAnalytics.count')}
                                            </Text>
                                        </Box>
                                    </Flex>
                                ))}
                            </Stack>
                        ) : (
                            <Box borderRadius="surface" borderWidth="1px" borderColor="border" overflow="auto">
                                <Table.Root minW="480px">
                                    <Table.Header>
                                        <Table.Row bg="surfaceContainer.low">
                                            <Table.ColumnHeader>{t('brandAnalytics.browser')}</Table.ColumnHeader>
                                            <Table.ColumnHeader>{t('brandAnalytics.os')}</Table.ColumnHeader>
                                            <Table.ColumnHeader>{t('brandAnalytics.device')}</Table.ColumnHeader>
                                            <Table.ColumnHeader>{t('brandAnalytics.location')}</Table.ColumnHeader>
                                            <Table.ColumnHeader>{t('brandAnalytics.count')}</Table.ColumnHeader>
                                        </Table.Row>
                                    </Table.Header>
                                    <Table.Body>
                                        {rows.map((row, i) => (
                                            <Table.Row key={i}>
                                                <Table.Cell>{row.browser || "—"}</Table.Cell>
                                                <Table.Cell>{row.os || "—"}</Table.Cell>
                                                <Table.Cell>{row.device_type || "—"}</Table.Cell>
                                                <Table.Cell>{locationOf(row)}</Table.Cell>
                                                <Table.Cell>{row.event_count}</Table.Cell>
                                            </Table.Row>
                                        ))}
                                    </Table.Body>
                                </Table.Root>
                            </Box>
                        )}
                    </Dialog.Body>
                    <Dialog.Footer>
                        <Button
                            variant="ghost"
                            color="muted"
                            _hover={{ bg: "border", color: "text" }}
                            onClick={onClose}
                        >
                            {t('common.close')}
                        </Button>
                    </Dialog.Footer>
                    <Dialog.CloseTrigger asChild>
                        <CloseButton size="sm" variant="ghost" aria-label={t('common.close')} />
                    </Dialog.CloseTrigger>
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root>
    );
}
