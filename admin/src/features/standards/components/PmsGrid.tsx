import { Box, Button, Dialog, Field, Flex, HStack, Input, Spinner, Stack, Text, Portal, useBreakpointValue } from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toaster } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { ErrorState, FullScreenDialogBar, LoadingState, SearchBar, TablePagination } from "@/components/common";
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
    const { t, language } = useLanguage();
    // en writes 2.5; pt and South American es write 2,5, where 2.5 reads as thousands.
    const decimalComma = language !== "en";
    const isMountedRef = useRef(false);
    const open = !!standard;
    const standardId = standard?.id ?? null;

    const [values, setValues] = useState<PmsValueResponse[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [isDetaching, setIsDetaching] = useState(false);
    const [isScrolled, setIsScrolled] = useState(false);
    const compact = useBreakpointValue({ base: true, md: false }, { ssr: false }) ?? false;

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    // A sync refetch keeps the rows mounted: the skeleton would drop focus and any draft.
    const load = useCallback(async (id: string, quiet = false) => {
        if (!quiet) setIsLoading(true);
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
        void load(standardId, true);
    });

    const filtered = values.filter((v) =>
        v.cultivar_name?.toLowerCase().includes(search.toLowerCase())
    );
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    // A delete or a sync can empty the last page under the reader.
    const currentPage = Math.min(page, totalPages);
    const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    // Resolves to the error to show under the field, or null once the value is stored.
    const handleCommit = useCallback(async (cultivarId: string, raw: string): Promise<string | null> => {
        if (!standardId) return t('standards.pmsSaveError');
        const trimmed = raw.trim();

        try {
            if (trimmed === "") {
                await clearPmsValue(standardId, cultivarId);
                setValues((prev) => prev.map((v) => v.cultivar_id === cultivarId ? { ...v, pms: null } : v));
                return null;
            }

            // Comma-aware: pt-BR decimals are the expected input, and a type="number" input
            // already blanks what Number() would reject — indistinguishable from clearing.
            const parsed = parseNumber(trimmed);
            if (!Number.isFinite(parsed) || parsed <= 0) return t('standards.pmsInvalidError');

            await setPmsValue(standardId, cultivarId, parsed);
            setValues((prev) => prev.map((v) => v.cultivar_id === cultivarId ? { ...v, pms: parsed } : v));
            return null;
        } catch (err) {
            return t(pmsSaveErrorKey(err));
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
                title: t('standards.detachErrorToast'),
                description: t('standards.saveErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            if (isMountedRef.current) setIsDetaching(false);
        }
    }, [standard, onDetached, t]);

    const isShared = (standard?.shared_with.length ?? 0) > 0;
    const title = standard?.name ?? "";

    const [prevOpen, setPrevOpen] = useState(open);
    if (open !== prevOpen) {
        setPrevOpen(open);
        if (open) setIsScrolled(false);
    }

    const handleOpenChange = ({ open: next }: { open: boolean }) => {
        if (!next) onClose();
    };

    // Escape in a field with an unsaved edit drops the edit, not the dialog.
    const handleEscape = (e: KeyboardEvent) => {
        if (e.target instanceof HTMLElement && e.target.hasAttribute("data-pms-edited")) e.preventDefault();
    };

    const content = (
        <Stack gap={3}>
            {isShared && standard && (
                <Flex
                    align={{ base: "flex-start", sm: "center" }}
                    direction={{ base: "column", sm: "row" }}
                    justify="space-between"
                    gap={2}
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

            <SearchBar
                value={search}
                placeholder={t('standards.searchPlaceholder')}
                onChange={(val) => { setSearch(val); setPage(1); }}
            />

            {isLoading ? (
                <LoadingState rows={4} rowHeight={density.row} columns={["1fr", "100px"]} />
            ) : error ? (
                <ErrorState message={error} onRetry={() => standardId && load(standardId)} />
            ) : (
                <Box>
                    <Box borderRadius="surface" border="1px solid" borderColor="border" overflow="hidden">
                        <Flex
                            justify="space-between"
                            gap={3}
                            px={{ base: 3, sm: 4 }}
                            py={3}
                            bg="surfaceContainer.low"
                            textStyle="label"
                            color="muted"
                            aria-hidden
                        >
                            <Text>{t('standards.columnCultivar')}</Text>
                            <Text>{t('standards.pmsColumn')}</Text>
                        </Flex>
                        <Box as="ul" listStyleType="none" m={0} p={0}>
                            {paginated.map((v) => (
                                <PmsRow
                                    key={v.cultivar_id}
                                    value={v}
                                    decimalComma={decimalComma}
                                    ariaLabel={t('standards.pmsInputAria', { name: v.cultivar_name })}
                                    onCommit={(raw) => handleCommit(v.cultivar_id, raw)}
                                />
                            ))}
                        </Box>
                    </Box>

                    <TablePagination
                        page={currentPage}
                        totalPages={totalPages}
                        totalRecords={filtered.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setPage}
                    />
                </Box>
            )}
        </Stack>
    );

    // Values save as each field is left, so neither layout carries a save action.
    if (compact) {
        return (
            <Dialog.Root open={open} onOpenChange={handleOpenChange} onEscapeKeyDown={handleEscape} motionPreset="slide-in-bottom">
                <Portal>
                    {/* Geometry on positioner and content both: the recipe base outranks size="full". */}
                    <Dialog.Positioner p={0} pt={0} pb={0} px={0} alignItems="stretch" overflow="hidden">
                        <Dialog.Backdrop />
                        <Dialog.Content w="100vw" maxW="100vw" h="100dvh" maxH="100dvh" m={0} borderRadius="none" boxShadow="none">
                            <FullScreenDialogBar title={title} onClose={onClose} isScrolled={isScrolled} />
                            <Dialog.Body
                                flex="1"
                                overflowY="auto"
                                overscrollBehavior="contain"
                                ps="max(var(--chakra-spacing-4), env(safe-area-inset-left))"
                                pe="max(var(--chakra-spacing-4), env(safe-area-inset-right))"
                                pt={2}
                                pb="calc(var(--chakra-spacing-6) + env(safe-area-inset-bottom))"
                                onScroll={(e) => setIsScrolled(e.currentTarget.scrollTop > 0)}
                            >
                                {content}
                            </Dialog.Body>
                        </Dialog.Content>
                    </Dialog.Positioner>
                </Portal>
            </Dialog.Root>
        );
    }

    return (
        <Dialog.Root open={open} onOpenChange={handleOpenChange} onEscapeKeyDown={handleEscape}>
            <Portal>
                <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                    <Dialog.Backdrop />
                    <Dialog.Content borderRadius="surface" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto" maxW="640px">
                        <Dialog.Header>
                            <Dialog.Title>{title}</Dialog.Title>
                        </Dialog.Header>
                        <Dialog.Body>{content}</Dialog.Body>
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
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    );
}

function PmsRow({
    value,
    decimalComma,
    ariaLabel,
    onCommit,
}: {
    value: PmsValueResponse;
    decimalComma: boolean;
    ariaLabel: string;
    onCommit: (raw: string) => Promise<string | null>;
}) {
    const confirmed = value.pms === null ? "" : decimalComma ? String(value.pms).replace(".", ",") : String(value.pms);
    const [prevPms, setPrevPms] = useState(value.pms);
    const [draft, setDraft] = useState(confirmed);
    const [rowError, setRowError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    // Reset from props during render, per React's guidance, when the confirmed value
    // changes after a commit or refetch.
    if (prevPms !== value.pms) {
        setPrevPms(value.pms);
        setDraft(confirmed);
        setRowError(null);
    }

    const edited = draft !== confirmed || rowError !== null;

    const commit = () => {
        // Enter then Tab would otherwise send the same value twice.
        if (isSaving) return;
        const trimmed = draft.trim();
        // Same number typed another way ("250,0") is no change either; snap the text back.
        if (trimmed === confirmed || (trimmed !== "" && parseNumber(trimmed) === value.pms)) {
            setDraft(confirmed);
            setRowError(null);
            return;
        }
        setIsSaving(true);
        void onCommit(draft).then((message) => {
            setIsSaving(false);
            setRowError(message);
        });
    };

    return (
        <Box as="li" borderTop="1px solid" borderColor="border" px={{ base: 3, sm: 4 }} py={2}>
            <Field.Root invalid={!!rowError}>
                <Flex align="center" gap={3} w="full">
                    <Text flex="1" minW={0} textStyle="body" color="text">
                        {value.cultivar_name}
                    </Text>
                    <HStack gap={2} flexShrink={0}>
                        {isSaving && <Spinner size="xs" />}
                        <Input
                            size="sm"
                            type="text"
                            inputMode="decimal"
                            aria-label={ariaLabel}
                            value={draft}
                            placeholder="—"
                            onChange={(e) => setDraft(e.target.value)}
                            onBlur={commit}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") commit();
                                if (e.key === "Escape" && edited) {
                                    setDraft(confirmed);
                                    setRowError(null);
                                }
                            }}
                            data-pms-edited={edited ? "" : undefined}
                            // Read-only, not disabled: disabling would drop focus mid-save.
                            readOnly={isSaving}
                            w={{ base: "88px", sm: "100px" }}
                        />
                    </HStack>
                </Flex>
                <Field.ErrorText textStyle="bodySm" ms="auto" textAlign="end">{rowError}</Field.ErrorText>
            </Field.Root>
        </Box>
    );
}
