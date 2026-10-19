import { Box, Button, CloseButton, Dialog, Flex, HStack, Input, Spinner, Table, Text, Portal } from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toaster } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { ErrorState, LoadingState, SearchBar, TablePagination } from "@/components/common";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
import {
    type StandardResponse,
    type PmsValueResponse,
    getPmsValues,
    setPmsValue,
    clearPmsValue,
    updateStandard,
} from "@/features/standards";
import { useLanguage } from "@/i18n";
import { density } from "@/theme/density";
import { parseNumber } from "@/utils";

const PAGE_SIZE = 10;

interface Props {
    standard: StandardResponse | null;
    onClose: () => void;
    onDetached?: (standard: StandardResponse) => void;
}

// The API refuses a value it would have to round or could not store; name the limit.
function pmsSaveErrorKey(err: unknown) {
    if (err instanceof ApiError && err.code === 'pms_too_precise') return 'standards.pmsTooPreciseError' as const;
    if (err instanceof ApiError && err.code === 'pms_out_of_range') return 'standards.pmsOutOfRangeError' as const;
    return 'standards.pmsSaveError' as const;
}

export function PmsGrid({ standard, onClose, onDetached }: Props) {
    const { t } = useLanguage();
    const isMountedRef = useRef(false);
    const open = !!standard;
    const standardId = standard?.id ?? null;

    const [values, setValues] = useState<PmsValueResponse[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [savingId, setSavingId] = useState<string | null>(null);
    const [isDetaching, setIsDetaching] = useState(false);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    const load = useCallback(async (id: string) => {
        setIsLoading(true);
        try {
            const fresh = await getPmsValues(id);
            if (!isMountedRef.current) return;
            setValues(fresh);
            setError(null);
        } catch {
            if (!isMountedRef.current) return;
            setError(t('standards.pmsLoadError'));
        } finally {
            if (isMountedRef.current) setIsLoading(false);
        }
    }, [t]);

    useEffect(() => {
        if (!standardId) return;
        setSearch("");
        setPage(1);
        void load(standardId);
    }, [standardId, load]);

    // PMS values have no offline cache, so without this re-sync an edit made from
    // another grid on the same shared standard stays invisible until reopen.
    useEntitySync(SSE_ENTITIES.standards, () => {
        if (!standardId || !open) return;
        void load(standardId);
    });

    const filtered = values.filter((v) =>
        v.cultivar_name?.toLowerCase().includes(search.toLowerCase())
    );
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    // A delete or a sync can empty the last page under the reader.
    const currentPage = Math.min(page, totalPages);
    const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    // Returns whether the commit was accepted, so the row can revert its draft.
    const handleCommit = useCallback(async (cultivarId: string, raw: string): Promise<boolean> => {
        if (!standardId) return false;
        const trimmed = raw.trim();

        setSavingId(cultivarId);
        try {
            if (trimmed === "") {
                await clearPmsValue(standardId, cultivarId);
                setValues((prev) => prev.map((v) => v.cultivar_id === cultivarId ? { ...v, pms: null } : v));
                return true;
            }

            // Comma-aware: pt-BR decimals are the expected input, and a type="number" input
            // already blanks what Number() would reject — indistinguishable from clearing.
            const parsed = parseNumber(trimmed);
            if (!Number.isFinite(parsed) || parsed <= 0) {
                // Invalid entry — reject without touching `values` or calling
                // the API; the row reverts its own draft on a false return.
                return false;
            }

            await setPmsValue(standardId, cultivarId, parsed);
            setValues((prev) => prev.map((v) => v.cultivar_id === cultivarId ? { ...v, pms: parsed } : v));
            return true;
        } catch (err) {
            toaster.create({
                title: t(pmsSaveErrorKey(err)),
                type: "error",
                duration: 4000,
                closable: true,
            });
            return false;
        } finally {
            if (isMountedRef.current) setSavingId(null);
        }
    }, [standardId, t]);

    const handleMakeIndependent = useCallback(async () => {
        if (!standard) return;
        setIsDetaching(true);
        try {
            const updated = await updateStandard(standard.id, { detach: true });
            onDetached?.(updated);
            toaster.create({
                title: t('standards.detachedToast'),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch {
            toaster.create({
                title: t('standards.saveErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            if (isMountedRef.current) setIsDetaching(false);
        }
    }, [standard, onDetached, t]);

    const isShared = (standard?.shared_with.length ?? 0) > 0;

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Portal>
                <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                    <Dialog.Backdrop />
                    <Dialog.Content borderRadius="surface" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto" maxW="640px">
                        <Dialog.Header>
                            <Dialog.Title>{standard?.name}</Dialog.Title>
                        </Dialog.Header>
                        <Dialog.Body>
                            {isShared && standard && (
                                <Flex
                                    align={{ base: "flex-start", sm: "center" }}
                                    direction={{ base: "column", sm: "row" }}
                                    justify="space-between"
                                    gap={2}
                                    mb={4}
                                    p={3}
                                    borderRadius="control"
                                    bg="primaryContainer"
                                >
                                    <Text textStyle="body" color="onPrimaryContainer">
                                        {t('standards.sharedBanner', {
                                            brands: standard.shared_with.map((b) => b.brand_name).join(", "),
                                        })}
                                    </Text>
                                    <Button
                                        size="xs"
                                        variant="outline"
                                        flexShrink={0}
                                        // A thumb target below md; the dense desktop row keeps the xs height.
                                        minH={{ base: 12, md: "auto" }}
                                        borderColor="primary"
                                        color="primary"
                                        _hover={{ bg: "onPrimaryContainer/10" }}
                                        onClick={handleMakeIndependent}
                                        loading={isDetaching}
                                    >
                                        {t('standards.makeIndependent')}
                                    </Button>
                                </Flex>
                            )}

                            <Box mb={3}>
                                <SearchBar
                                    value={search}
                                    placeholder={t('standards.searchPlaceholder')}
                                    onChange={(val) => { setSearch(val); setPage(1); }}
                                />
                            </Box>

                            {isLoading ? (
                                <LoadingState rows={4} rowHeight={density.row} columns={["1fr", "100px"]} />
                            ) : error ? (
                                <ErrorState message={error} onRetry={() => standardId && load(standardId)} />
                            ) : (
                                <>
                                    <Box borderRadius="surface" border="1px solid" borderColor="border" overflow="auto">
                                        <Table.Root minW="260px">
                                            <Table.Header>
                                                <Table.Row bg="surfaceContainer.low">
                                                    <Table.ColumnHeader px={{ base: 3, sm: 4 }} py={3} textStyle="label" color="muted" textTransform="uppercase">
                                                        {t('standards.columnCultivar')}
                                                    </Table.ColumnHeader>
                                                    <Table.ColumnHeader px={{ base: 3, sm: 4 }} py={3} textStyle="label" color="muted" textTransform="uppercase" w={{ base: "112px", sm: "140px" }}>
                                                        {t('standards.pmsColumn')}
                                                    </Table.ColumnHeader>
                                                </Table.Row>
                                            </Table.Header>
                                            <Table.Body>
                                                {paginated.map((v) => (
                                                    <PmsRow
                                                        key={v.cultivar_id}
                                                        value={v}
                                                        isSaving={savingId === v.cultivar_id}
                                                        unsetLabel={t('standards.pmsUnset')}
                                                        onCommit={(raw) => handleCommit(v.cultivar_id, raw)}
                                                    />
                                                ))}
                                            </Table.Body>
                                        </Table.Root>
                                    </Box>

                                    <TablePagination
                                        page={currentPage}
                                        totalPages={totalPages}
                                        totalRecords={filtered.length}
                                        pageSize={PAGE_SIZE}
                                        onPageChange={setPage}
                                    />
                                </>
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

function PmsRow({
    value,
    isSaving,
    unsetLabel,
    onCommit,
}: {
    value: PmsValueResponse;
    isSaving: boolean;
    unsetLabel: string;
    onCommit: (raw: string) => Promise<boolean>;
}) {
    const [prevPms, setPrevPms] = useState(value.pms);
    const [draft, setDraft] = useState(value.pms === null ? "" : String(value.pms));

    // Reset from props during render, per React's guidance, when the confirmed value
    // changes after a commit or refetch.
    if (prevPms !== value.pms) {
        setPrevPms(value.pms);
        setDraft(value.pms === null ? "" : String(value.pms));
    }

    const handleBlur = () => {
        const trimmed = draft.trim();
        const confirmed = value.pms === null ? "" : String(value.pms);
        // Same number typed another way ("250,0") is no change either; snap the text back.
        if (trimmed === confirmed || (trimmed !== "" && parseNumber(trimmed) === value.pms)) {
            setDraft(confirmed);
            return;
        }
        void onCommit(draft).then((accepted) => {
            // A rejected commit never changes value.pms, so the render-time reset above never
            // fires — snap the draft back explicitly.
            if (!accepted) {
                setDraft(value.pms === null ? "" : String(value.pms));
            }
        });
    };

    return (
        <Table.Row borderTop="1px solid" borderColor="border">
            <Table.Cell px={{ base: 3, sm: 4 }} py={2} textStyle="body" color="text">
                {value.cultivar_name}
            </Table.Cell>
            <Table.Cell px={{ base: 3, sm: 4 }} py={2}>
                <HStack gap={2}>
                    <Input
                        size="sm"
                        type="text"
                        inputMode="decimal"
                        value={draft}
                        placeholder={unsetLabel}
                        onChange={(e) => setDraft(e.target.value)}
                        onBlur={handleBlur}
                        disabled={isSaving}
                        w={{ base: "88px", sm: "100px" }}
                    />
                    {isSaving && <Spinner size="xs" />}
                </HStack>
            </Table.Cell>
        </Table.Row>
    );
}
