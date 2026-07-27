import { Box, Button, Flex, HStack, IconButton, Separator, Spinner, Stack, Text, Badge } from "@chakra-ui/react";
import { useCallback, useEffect, useState } from "react";
import { LuPencil, LuTrash2, LuTable2 } from "react-icons/lu";
import { MdAdd } from "react-icons/md";
import { toaster } from "@/components/ui";
import { ErrorState } from "@/components/common";
import { useEvents } from "@/features/events";
import {
    type StandardResponse,
    getStandards,
    deleteStandard,
    StandardDialog,
    RenameStandardDialog,
    PmsGrid,
} from "@/features/standards";
import { useLanguage } from "@/i18n";

interface Props {
    brandId: string;
}

function sharedNames(standard: StandardResponse): string {
    return standard.shared_with.map((b) => b.brand_name).join(", ");
}

export function StandardsSection({ brandId }: Props) {
    const { t } = useLanguage();
    const { lastEvent } = useEvents();

    const [standards, setStandards] = useState<StandardResponse[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [createOpen, setCreateOpen] = useState(false);
    const [renamingStandard, setRenamingStandard] = useState<StandardResponse | null>(null);
    const [pmsStandard, setPmsStandard] = useState<StandardResponse | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            const fresh = await getStandards(brandId);
            setStandards(fresh);
            setError(null);
        } catch {
            setError(t('standards.loadError'));
        } finally {
            setIsLoading(false);
        }
    }, [brandId, t]);

    useEffect(() => {
        setIsLoading(true);
        void load();
    }, [load]);

    // Re-sync whenever any brand's standards change server-side (rename,
    // detach, share/copy creation elsewhere) — this feature has no offline
    // cache to fall back on, so a live refetch is the only way to catch up.
    useEffect(() => {
        if (!lastEvent) return;
        if (lastEvent.entity === "brand_standards") {
            void load();
        }
    }, [lastEvent, load]);

    const handleCreated = useCallback((created: StandardResponse) => {
        setStandards((prev) => [...prev, created]);
        setCreateOpen(false);
    }, []);

    const handleRenamed = useCallback((updated: StandardResponse) => {
        setStandards((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        setRenamingStandard(null);
    }, []);

    // Detaching from the PMS grid's banner keeps the grid open — its
    // `standard` prop is this same state, so refreshing it reflects the
    // now-empty shared_with without an extra refetch.
    const handleDetached = useCallback((updated: StandardResponse) => {
        setStandards((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        setPmsStandard(updated);
    }, []);

    const handleDeleteClick = async (id: string) => {
        if (deletingId !== id) {
            setDeletingId(id);
            return;
        }

        try {
            await deleteStandard(id);
            setStandards((prev) => prev.filter((s) => s.id !== id));
            setDeletingId(null);
        } catch {
            setDeletingId(null);
            toaster.create({
                title: t('standards.removeErrorToast'),
                description: t('standards.removeErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        }
    };

    return (
        <Box>
            <Flex align="center" justify="space-between" mb={3}>
                <Text fontSize="sm" fontWeight="600" color="text">
                    {t('standards.sectionTitle')}
                </Text>
            </Flex>

            {isLoading ? (
                <Flex align="center" justify="center" w="full" minH="80px">
                    <Spinner size="md" />
                </Flex>
            ) : error ? (
                <ErrorState message={error} onRetry={load} />
            ) : (
                <Stack gap={2}>
                    {standards.length === 0 && (
                        <Text fontSize="sm" color="muted" py={4} textAlign="center">
                            {t('standards.empty')}
                        </Text>
                    )}

                    {standards.map((standard) => (
                        <Box key={standard.id}>
                            <HStack py={2} gap={3}>
                                <Box flex="1" minW={0}>
                                    <Text fontSize="sm" fontWeight="500" color="text" lineClamp={1}>
                                        {standard.name}
                                    </Text>
                                    {standard.shared_with.length > 0 && (
                                        <Badge
                                            mt={1}
                                            bg={{ _light: "pasture.50", _dark: "pasture.900" }}
                                            color={{ _light: "pasture.700", _dark: "pasture.300" }}
                                            borderRadius="full"
                                            px={2}
                                            fontWeight="600"
                                            fontSize="xs"
                                        >
                                            {t('standards.sharedBadge', { brands: sharedNames(standard) })}
                                        </Badge>
                                    )}
                                </Box>

                                <HStack gap={1} flexShrink={0}>
                                    <Button
                                        size="xs"
                                        variant="outline"
                                        borderColor={{ _light: "pasture.200", _dark: "pasture.700" }}
                                        color={{ _light: "pasture.700", _dark: "pasture.300" }}
                                        borderRadius="full"
                                        px={2}
                                        fontWeight="600"
                                        _hover={{ bg: { _light: "pasture.50", _dark: "pasture.900" } }}
                                        onClick={() => setPmsStandard(standard)}
                                    >
                                        <LuTable2 />
                                        {t('standards.pmsColumn')}
                                    </Button>

                                    <IconButton
                                        size="xs"
                                        variant="ghost"
                                        color="muted"
                                        borderRadius="md"
                                        aria-label={t('standards.editAria')}
                                        _hover={{ color: { _light: "pasture.700", _dark: "pasture.300" }, bg: { _light: "pasture.50", _dark: "pasture.900" } }}
                                        onClick={() => setRenamingStandard(standard)}
                                    >
                                        <LuPencil />
                                    </IconButton>

                                    <Button
                                        size="xs"
                                        variant="ghost"
                                        borderRadius="md"
                                        px={2}
                                        fontWeight="500"
                                        color={deletingId === standard.id ? "white" : "muted"}
                                        bg={deletingId === standard.id ? "red.500" : "transparent"}
                                        _hover={{
                                            color: deletingId === standard.id ? "white" : { _light: "red.500", _dark: "red.400" },
                                            bg: deletingId === standard.id ? "red.600" : { _light: "red.50", _dark: "red.900" },
                                        }}
                                        onClick={() => handleDeleteClick(standard.id)}
                                        onBlur={() => setDeletingId(null)}
                                        title={deletingId === standard.id ? t('standards.deleteConfirm') : undefined}
                                    >
                                        {deletingId === standard.id ? t('standards.confirmButton') : <LuTrash2 />}
                                    </Button>
                                </HStack>
                            </HStack>

                            <Separator borderColor="border" />
                        </Box>
                    ))}

                    <Button
                        variant="ghost"
                        size="sm"
                        color={{ _light: "pasture.600", _dark: "pasture.400" }}
                        _hover={{ bg: { _light: "pasture.50", _dark: "pasture.900" } }}
                        onClick={() => setCreateOpen(true)}
                        mt={2}
                    >
                        <MdAdd />
                        {t('standards.addButton')}
                    </Button>
                </Stack>
            )}

            <StandardDialog
                open={createOpen}
                brandId={brandId}
                onClose={() => setCreateOpen(false)}
                onCreated={handleCreated}
            />

            <RenameStandardDialog
                standard={renamingStandard}
                onClose={() => setRenamingStandard(null)}
                onRenamed={handleRenamed}
            />

            <PmsGrid
                standard={pmsStandard}
                onClose={() => setPmsStandard(null)}
                onDetached={handleDetached}
            />
        </Box>
    );
}
