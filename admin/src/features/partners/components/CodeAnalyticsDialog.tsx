import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Box, Button, CloseButton, Dialog, Flex, HStack, Icon, Stack, Table, Text, useBreakpointValue, Portal } from "@chakra-ui/react";
import { MdExpandMore, MdOutlineInsights } from "react-icons/md";
import { EmptyState, ErrorState, LoadingState } from "@/components/common";
import { getPartnerBrandLoginAnalytics, type LoginAnalyticsBreakdown, type PartnerBrand } from "@/features/partners";
import { useLanguage } from "@/i18n";
import { deviceTypeLabel } from "@/utils/deviceType";

interface Props {
    code: PartnerBrand | null;
    title: ReactNode;
    onClose: () => void;
}

function locationOf(row: LoginAnalyticsBreakdown): string {
    return [row.geo_city, row.geo_state, row.geo_country].filter(Boolean).join(", ") || "—";
}

export function CodeAnalyticsDialog({ code, title, onClose }: Props) {
    const { t } = useLanguage();
    // Cinco colunas não cabem num celular de 390px. Um branch, nunca toggle de display em CSS: duas
    // superfícies montadas se marcam aria-hidden.
    const isNarrow = useBreakpointValue({ base: true, sm: false }, { ssr: false });
    const open = !!code;
    const codeId = code?.id ?? null;

    const [rows, setRows] = useState<LoginAnalyticsBreakdown[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    // Índices de linha só valem para as linhas com que vieram.
    const [expandedRow, setExpandedRow] = useState<number | null>(null);

    const load = useCallback(async (id: string) => {
        setIsLoading(true);
        setExpandedRow(null);
        try {
            const fresh = await getPartnerBrandLoginAnalytics(id);
            setRows(fresh);
            setError(null);
        } catch {
            setError(t('brandAnalytics.loadError'));
        } finally {
            setIsLoading(false);
        }
    }, [t]);

    useEffect(() => {
        if (!codeId) return;
        void load(codeId);
    }, [codeId, load]);

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Portal>
                <Dialog.Backdrop />
                <Dialog.Positioner>
                    <Dialog.Content maxW="640px">
                        <Dialog.Header>
                            <Dialog.Title>{title}</Dialog.Title>
                        </Dialog.Header>
                        <Dialog.Body>
                            <Text textStyle="bodySm" color="muted" mb={3}>
                                {t('brandAnalytics.cityApproximate')}
                            </Text>

                            {isLoading ? (
                                <LoadingState columns={["1fr", "1fr", "1fr", "2fr", "1fr"]} />
                            ) : error ? (
                                <ErrorState message={error} onRetry={() => codeId && load(codeId)} />
                            ) : rows.length === 0 ? (
                                <EmptyState icon={MdOutlineInsights} title={t('brandAnalytics.empty')} />
                            ) : isNarrow ? (
                                <Stack gap={2}>
                                    {rows.map((row, i) => {
                                        const isExpanded = expandedRow === i;
                                        const device = deviceTypeLabel(row.device_type, t);
                                        return (
                                            <Box
                                                key={i}
                                                borderRadius="surface"
                                                borderWidth="1px"
                                                borderColor="border"
                                            >
                                                <Flex
                                                    as="button"
                                                    w="full"
                                                    textAlign="left"
                                                    aria-expanded={isExpanded}
                                                    onClick={() => setExpandedRow(isExpanded ? null : i)}
                                                    borderRadius="surface"
                                                    px={3}
                                                    py={2}
                                                    gap={3}
                                                    align="center"
                                                    justify="space-between"
                                                    _hover={{ bg: "surfaceContainer.low", cursor: "pointer" }}
                                                >
                                                    <Box minW={0}>
                                                        <HStack gap={1}>
                                                            <Text textStyle="body" color="text" truncate>
                                                                {row.browser || "—"}
                                                            </Text>
                                                            {/* Um travessão aqui pareceria sufixo solto no nome do
                                                                 navegador, então SO/dispositivo desconhecido não diz nada. */}
                                                            {[row.os, device].filter(Boolean).length > 0 && (
                                                                <Text textStyle="bodySm" color="muted" truncate>
                                                                    {[row.os, device].filter(Boolean).join(" · ")}
                                                                </Text>
                                                            )}
                                                        </HStack>
                                                        <Text textStyle="bodySm" color="muted" truncate>
                                                            {locationOf(row)}
                                                        </Text>
                                                    </Box>
                                                    <HStack gap={2} flexShrink={0}>
                                                        {/* Empilhado não há cabeçalho de coluna, então
                                                             o número se nomeia. */}
                                                        <Box textAlign="end">
                                                            <Text textStyle="metric" color="text">
                                                                {row.event_count}
                                                            </Text>
                                                            <Text textStyle="label" color="muted">
                                                                {t('brandAnalytics.count')}
                                                            </Text>
                                                        </Box>
                                                        <Icon
                                                            as={MdExpandMore}
                                                            color="muted"
                                                            boxSize={5}
                                                            transform={isExpanded ? "rotate(180deg)" : undefined}
                                                            transition="transform 150ms"
                                                        />
                                                    </HStack>
                                                </Flex>
                                                {isExpanded && (
                                                    <Stack gap={2} px={3} pb={3} pt={1} borderTopWidth="1px" borderColor="border">
                                                        {([
                                                            ['brandAnalytics.browser', row.browser],
                                                            ['brandAnalytics.os', row.os],
                                                            ['brandAnalytics.device', device],
                                                            ['brandAnalytics.location', locationOf(row)],
                                                        ] as const).map(([key, value]) => (
                                                            <Box key={key}>
                                                                <Text textStyle="label" color="muted">
                                                                    {t(key)}
                                                                </Text>
                                                                <Text textStyle="bodySm" color="text">
                                                                    {value || "—"}
                                                                </Text>
                                                            </Box>
                                                        ))}
                                                    </Stack>
                                                )}
                                            </Box>
                                        );
                                    })}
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
                                                    <Table.Cell>{deviceTypeLabel(row.device_type, t) || "—"}</Table.Cell>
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
            </Portal>
        </Dialog.Root>
    );
}
