import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Badge, Button, Flex, Grid, Link, Stack, Text } from "@chakra-ui/react";
import { MdDeleteOutline, MdEdit, MdOpenInNew, MdSearchOff } from "react-icons/md";
import { ConfirmDialog, EmptyState, LoadingState } from "@/components/common";
import { RecordActions, RecordHeader } from "@/components/common/recordPage";
import { toaster } from "@/components/ui";
// Direct path: the layout barrel re-exports AccountSurface, which reaches pages again.
import { usePageHeader } from "@/components/layout/PageHeaderContext";
import { type CultivarDetailsRequest, CULTIVAR_USES, useCultivars } from "@/features/cultivars";
import { CultivarDialog, type CultivarSubmitData } from "@/features/cultivars/components/CultivarDialog";
import { type DictKey, useLanguage } from "@/i18n";
import { ApiError } from "@/lib/api";
import { DetailCard, DetailRow, ScaleRow, Value } from "./cards";
import { DetailsDialog } from "./DetailsDialog";
import { GROUPS, RANGES, SCALE_LABELS, SCALE_STEP_LABELS, SOURCE_LABELS, USE_LABELS } from "./fields";
import { formatCalendarDate, formatRange } from "./format";

const SAVE_ERRORS: Record<string, DictKey> = {
    range_inverted: 'cultivarsDetails.rangeInvertedError',
    range_negative: 'cultivarsDetails.rangeNegativeError',
    percent_out_of_range: 'cultivarsDetails.percentOutOfRangeError',
    invalid_source_url: 'cultivarsDetails.invalidSourceUrlError',
    source_title_too_long: 'cultivarsDetails.sourceTitleTooLongError',
    invalid_date: 'cultivarsDetails.invalidDateError',
};

export function CultivarPage() {
    usePageHeader('pageTitles.cultivars', '/cultivars');
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { t, locale } = useLanguage();
    const {
        cultivars, isLoading, details, isDetailsLoading, error, saveDetails, setCultivarId, update, remove,
    } = useCultivars();
    const cultivar = cultivars.find((c) => c.id === id) ?? null;

    const [editingDetails, setEditingDetails] = useState(false);
    const [identityOpen, setIdentityOpen] = useState(false);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);

    // The provider fetches fresh details for whichever id is set; a cached record can
    // be older than another staff member's save.
    useEffect(() => {
        if (!id) return;
        setCultivarId(id);
        return () => setCultivarId(null);
    }, [id, setCultivarId]);

    const shown = error ? null : details;

    const handleSaveDetails = async (dto: CultivarDetailsRequest) => {
        try {
            await saveDetails(dto);
            toaster.create({ title: t('cultivarsDetails.savedToast'), type: "success", duration: 3000, closable: true });
        } catch (err) {
            const key = err instanceof ApiError && err.code ? SAVE_ERRORS[err.code] : undefined;
            toaster.create({
                title: t('cultivarsDetails.saveErrorToast'),
                description: t(key ?? 'cultivarsDetails.genericRetry'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            throw err;
        }
    };

    const handleIdentitySubmit = async (data: CultivarSubmitData) => {
        if (!cultivar) return;
        try {
            await update(cultivar.id, data);
            toaster.create({
                title: t('cultivars.updatedToast'),
                description: t('cultivars.updatedDescription', { name: data.name }),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch (err) {
            toaster.create({
                title: t('cultivars.updateErrorToast'),
                description: t('cultivars.saveErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            throw err;
        }
    };

    const handleDelete = async () => {
        if (!cultivar) return;
        setDeleting(true);
        try {
            await remove(cultivar.id);
            toaster.create({
                title: t('cultivars.removedToast'),
                description: t('cultivars.removedDescription', { name: cultivar.name }),
                type: "success",
                duration: 3000,
                closable: true,
            });
            navigate("/cultivars", { replace: true });
        } catch {
            setConfirmingDelete(false);
            toaster.create({
                title: t('cultivars.removeErrorToast'),
                description: t('cultivars.removeErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setDeleting(false);
        }
    };

    if (isLoading) return <LoadingState rows={4} columns={["40%", "1fr"]} />;

    if (!cultivar) {
        return (
            <EmptyState
                icon={MdSearchOff}
                title={t('cultivarPage.notFoundTitle')}
                description={t('cultivarPage.notFoundBody')}
                action={{ label: t('cultivarPage.backToList'), onClick: () => navigate("/cultivars") }}
            />
        );
    }

    const uses = CULTIVAR_USES.filter((u) => shown?.uses?.includes(u));
    const cycleLabel = shown?.growth_cycle
        ? t(shown.growth_cycle === "perene" ? 'cultivarsDetails.perennial' : 'cultivarsDetails.annual')
        : null;
    const propagationLabel = shown?.propagation
        ? t(shown.propagation === "seed" ? 'cultivarsDetails.seed' : 'cultivarsDetails.seedlings')
        : null;

    return (
        <Stack gap={6}>
            <RecordHeader
                parentTo="/cultivars"
                parentLabel={t('pageTitles.cultivars')}
                name={cultivar.name}
                facts={(
                    <>
                        {cultivar.is_brs && (
                            <Badge borderRadius="full" px={2} bg="primaryContainer" color="onPrimaryContainer" textStyle="label">
                                BRS
                            </Badge>
                        )}
                        {/* The trade genus is its own field: it diverges from the binomial for Brachiaria and Panicum. */}
                        {cultivar.species_genus && (
                            <Text textStyle="body" color="muted">
                                {cultivar.species_genus}
                                {cultivar.species && <> · <Text as="span" fontStyle="italic">{cultivar.species}</Text></>}
                            </Text>
                        )}
                    </>
                )}
                actions={(
                    <RecordActions
                        editLabel={t('cultivarPage.editCultivar')}
                        onEdit={() => setIdentityOpen(true)}
                        menu={[{
                            key: "delete",
                            label: t('cultivars.deleteAria'),
                            icon: <MdDeleteOutline />,
                            destructive: true,
                            onSelect: () => setConfirmingDelete(true),
                        }]}
                    />
                )}
            />

            <Flex align="center" justify="space-between" gap={3} wrap="wrap">
                <Text as="h2" textStyle="sectionTitle" color="text">{t('cultivarPage.detailsTitle')}</Text>
                <Button
                    variant="outline"
                    borderColor="outline"
                    color="primary"
                    disabled={isDetailsLoading}
                    onClick={() => setEditingDetails(true)}
                >
                    <MdEdit aria-hidden="true" />
                    {t('cultivarPage.editDetails')}
                </Button>
            </Flex>

            <Grid templateColumns={{ base: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" }} gap={6} alignItems="start">
                <DetailCard title={t('cultivarPage.summaryCard')}>
                    <DetailRow label={t('cultivarsDetails.uses')}>
                        <Value value={uses.length ? uses.map((u) => t(USE_LABELS[u])).join(", ") : null} />
                    </DetailRow>
                    <DetailRow label={t('cultivarsDetails.growthCycle')}><Value value={cycleLabel} /></DetailRow>
                    <DetailRow label={t('cultivarsDetails.propagation')}><Value value={propagationLabel} /></DetailRow>
                </DetailCard>

                {GROUPS.map((g) => (
                    <DetailCard key={g.id} title={t(g.title)}>
                        {g.scales?.map((key) => {
                            const value = shown?.[key] ?? null;
                            return (
                                <ScaleRow
                                    key={key}
                                    label={t(SCALE_LABELS[key])}
                                    value={value}
                                    stepLabel={value != null && SCALE_STEP_LABELS[value] ? t(SCALE_STEP_LABELS[value]) : null}
                                />
                            );
                        })}
                        {g.ranges?.map((key) => (
                            <DetailRow key={key} label={t(RANGES[key].label)}>
                                <Value value={formatRange(shown?.[key])} unit={t(RANGES[key].unit)} />
                            </DetailRow>
                        ))}
                    </DetailCard>
                ))}

                <DetailCard title={t('cultivarPage.sourceCard')}>
                    <DetailRow label={t('cultivarsDetails.source')}>
                        <Value value={shown?.source ? t(SOURCE_LABELS[shown.source]) : null} />
                    </DetailRow>
                    <DetailRow label={t('cultivarsDetails.sourceTitle')}>
                        {shown?.source_url ? (
                            <Link href={shown.source_url} target="_blank" rel="noopener noreferrer" color="primary">
                                {shown.source_title || t('cultivarPage.openSource')}
                                <MdOpenInNew aria-hidden="true" />
                            </Link>
                        ) : (
                            <Value value={shown?.source_title ?? null} />
                        )}
                    </DetailRow>
                    <DetailRow label={t('cultivarsDetails.sourceCheckedOn')}>
                        <Value value={shown?.source_checked_on ? formatCalendarDate(shown.source_checked_on, locale) : null} />
                    </DetailRow>
                </DetailCard>
            </Grid>

            <DetailsDialog
                open={editingDetails}
                onClose={() => setEditingDetails(false)}
                details={shown}
                onSave={handleSaveDetails}
            />
            <CultivarDialog
                open={identityOpen}
                onClose={() => setIdentityOpen(false)}
                onSubmit={handleIdentitySubmit}
                cultivar={cultivar}
            />
            <ConfirmDialog
                open={confirmingDelete}
                title={t('cultivars.deleteDialogTitle', { name: cultivar.name })}
                description={t('cultivars.deleteDialogBody')}
                confirmLabel={t('cultivars.confirmButton')}
                isLoading={deleting}
                onConfirm={handleDelete}
                onClose={() => setConfirmingDelete(false)}
            />
        </Stack>
    );
}
