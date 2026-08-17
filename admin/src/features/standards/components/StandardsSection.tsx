import { Box, Button, Flex, HStack, IconButton, Separator, Stack, Text, Badge } from "@chakra-ui/react";
import { useCallback, useEffect, useState } from "react";
import { MdEdit, MdDeleteOutline, MdTableChart, MdAdd } from "react-icons/md";
import { toaster } from "@/components/ui";
import { ConfirmDialog, ErrorState, LoadingState } from "@/components/common";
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
import { density } from "@/theme/density";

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
    const [deletingStandard, setDeletingStandard] = useState<StandardResponse | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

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

    // No offline cache here, so a live refetch is the only way to catch a rename,
    // detach or share made elsewhere.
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

    // The grid stays open on detach and reads this same state, so refreshing it shows
    // the emptied shared_with without a second fetch.
    const handleDetached = useCallback((updated: StandardResponse) => {
        setStandards((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        setPmsStandard(updated);
    }, []);

    const handleDeleteConfirm = async () => {
        if (!deletingStandard) return;
        const id = deletingStandard.id;
        setIsDeleting(true);
        try {
            await deleteStandard(id);
            setStandards((prev) => prev.filter((s) => s.id !== id));
            setDeletingStandard(null);
        } catch {
            setDeletingStandard(null);
            toaster.create({
                title: t('standards.removeErrorToast'),
                description: t('standards.removeErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <Box>
            <Flex align="center" justify="space-between" mb={3}>
                <Text textStyle="body" fontWeight="section" color="text">
                    {t('standards.sectionTitle')}
                </Text>
            </Flex>

            {isLoading ? (
                <LoadingState rows={3} rowHeight={density.row} columns={["1fr", "80px"]} />
            ) : error ? (
                <ErrorState message={error} onRetry={load} />
            ) : (
                <Stack gap={2}>
                    {standards.length === 0 && (
                        <Text textStyle="body" color="muted" py={4} textAlign="center">
                            {t('standards.empty')}
                        </Text>
                    )}

                    {standards.map((standard) => (
                        <Box key={standard.id}>
                            <HStack py={2} gap={3}>
                                <Box flex="1" minW={0}>
                                    <Text textStyle="body" fontWeight="label" color="text" lineClamp={1}>
                                        {standard.name}
                                    </Text>
                                    {standard.shared_with.length > 0 && (
                                        <Badge
                                            mt={1}
                                            maxW="full"
                                            bg="primaryContainer"
                                            color="onPrimaryContainer"
                                            borderRadius="full"
                                            px={2}
                                            textStyle="label"
                                        >
                                            <Text as="span" lineClamp={1}>
                                                {t('standards.sharedBadge', { brands: sharedNames(standard) })}
                                            </Text>
                                        </Badge>
                                    )}
                                </Box>

                                <HStack gap={1} flexShrink={0}>
                                    <Button
                                        size="xs"
                                        variant="outline"
                                        borderColor="primary"
                                        color="primary"
                                        borderRadius="full"
                                        px={2}
                                        textStyle="label"
                                        _hover={{ bg: "primaryContainer" }}
                                        onClick={() => setPmsStandard(standard)}
                                    >
                                        <MdTableChart />
                                        {t('standards.pmsColumn')}
                                    </Button>

                                    <IconButton
                                        size="xs"
                                        variant="ghost"
                                        color="muted"
                                        borderRadius="control"
                                        aria-label={t('standards.editAria')}
                                        _hover={{ color: "onPrimaryContainer", bg: "primaryContainer" }}
                                        onClick={() => setRenamingStandard(standard)}
                                    >
                                        <MdEdit />
                                    </IconButton>

                                    <IconButton
                                        size="xs"
                                        variant="ghost"
                                        color="muted"
                                        borderRadius="control"
                                        aria-label={t('standards.deleteAria')}
                                        _hover={{ color: "danger", bg: "dangerContainer" }}
                                        onClick={() => setDeletingStandard(standard)}
                                    >
                                        <MdDeleteOutline />
                                    </IconButton>
                                </HStack>
                            </HStack>

                            <Separator borderColor="border" />
                        </Box>
                    ))}

                    <Button
                        variant="ghost"
                        size="sm"
                        color="primary"
                        _hover={{ bg: "primaryContainer" }}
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

            <ConfirmDialog
                open={!!deletingStandard}
                title={t('standards.deleteDialogTitle', { name: deletingStandard?.name ?? '' })}
                description={t('standards.deleteDialogBody')}
                confirmLabel={t('standards.confirmButton')}
                isLoading={isDeleting}
                onConfirm={handleDeleteConfirm}
                onClose={() => setDeletingStandard(null)}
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
