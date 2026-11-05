import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Badge, Flex, Grid, Link, Stack, Text } from "@chakra-ui/react";
import { MdDeleteOutline, MdFileDownload, MdFileUpload, MdOpenInNew, MdSearchOff } from "react-icons/md";
import { ConfirmDialog, EmptyState, LoadingState } from "@/components/common";
import { EditAction, RecordActions, RecordHeader } from "@/components/common/recordPage";
import { toaster } from "@/components/ui";
// Caminho direto: o barrel de layout reexporta AccountSurface, que chega às páginas de novo.
import { usePageHeader } from "@/components/layout/PageHeaderContext";
import {
    type CultivarDetailsRequest,
    CULTIVAR_USES,
    buildSingleDetailsFile,
    detailsFileName,
    parseDetailsFile,
    pickEntryForCultivar,
    readDetails,
    useCultivars,
} from "@/features/cultivars";
import { CultivarDialog, type CultivarSubmitData } from "@/features/cultivars/components/CultivarDialog";
import { useLanguage } from "@/i18n";
import { ApiError } from "@/lib/api";
import { DetailCard, DetailRow, ScaleRow, Value } from "./cards";
import { DetailsFilePicker } from "../transfer/DetailsFilePicker";
import { fileErrorText, issueText } from "../transfer/transferText";
import { saveBlob } from "@/utils/download";
import { DetailsDialog, type IncomingDetails } from "./DetailsDialog";
import { GROUPS, RANGES, SAVE_ERRORS, SCALE_LABELS, SCALE_STEP_LABELS, SOURCE_LABELS, USE_LABELS } from "./fields";
import { formatCalendarDate, formatRange } from "./format";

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
    const [incoming, setIncoming] = useState<IncomingDetails | null>(null);
    const pickerRef = useRef<HTMLInputElement>(null);

    // O provider busca detalhes novos para o id definido; um registro em cache pode ser anterior ao
    // salvamento de outra pessoa da equipe.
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

    const failImport = (description: string) =>
        toaster.create({ title: t('detailsTransfer.importErrorTitle'), description, type: "error", duration: 5000, closable: true });

    const handleExport = () => {
        if (!cultivar || !shown) return;
        const now = new Date();
        const file = buildSingleDetailsFile({ ...cultivar, details: shown }, now);
        saveBlob(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }), detailsFileName(now, cultivar.name));
        toaster.create({
            title: t('detailsTransfer.exportedToast'),
            description: t('detailsTransfer.exportedDescription', { count: 1 }),
            type: "success",
            duration: 3000,
            closable: true,
        });
    };

    // Só detalhes: seja qual for a identidade no arquivo, esta cultivar mantém a sua.
    const handleImportText = (text: string) => {
        if (!cultivar) return;
        const parsed = parseDetailsFile(text);
        if (!parsed.ok) return failImport(fileErrorText(t, parsed.error, parsed.version));
        const pick = pickEntryForCultivar(parsed.entries, cultivar.name);
        if ("error" in pick) {
            return failImport(pick.error === "empty"
                ? t('detailsTransfer.errorEmpty')
                : t('detailsTransfer.pickNoMatch', { name: cultivar.name }));
        }
        if (pick.entry.details == null) return failImport(t('detailsTransfer.pickNoDetails'));
        const read = readDetails(pick.entry.details);
        if (!read.ok) return failImport(issueText(t, read.issue));
        const sourceName = pick.sameName ? null : pick.entry.label;
        setIncoming({ details: read.details, sourceName });
        setEditingDetails(true);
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

    const sources = shown?.sources ?? [];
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
                        {/* O gênero comercial é campo próprio: difere do binômio em Brachiaria e Panicum. */}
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
                            key: "export",
                            label: t('detailsTransfer.exportDetails'),
                            icon: <MdFileDownload />,
                            disabled: !shown || isDetailsLoading,
                            onSelect: handleExport,
                        }, {
                            key: "import",
                            label: t('detailsTransfer.importDetails'),
                            icon: <MdFileUpload />,
                            onSelect: () => pickerRef.current?.click(),
                        }, {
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
                <EditAction
                    label={t('cultivarPage.editDetails')}
                    disabled={isDetailsLoading}
                    onEdit={() => { setIncoming(null); setEditingDetails(true); }}
                />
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
                    {sources.length === 0 && (
                        <DetailRow label={t('cultivarsDetails.sources')}><Value value={null} /></DetailRow>
                    )}
                    {sources.map((source, i) => (
                        <DetailRow key={i} label={t(SOURCE_LABELS[source.type])}>
                            {source.url ? (
                                <Link href={source.url} target="_blank" rel="noopener noreferrer" color="primary">
                                    {source.title || t('cultivarPage.openSource')}
                                    <MdOpenInNew aria-hidden="true" />
                                </Link>
                            ) : (
                                <Value value={source.title} />
                            )}
                            {source.checked_on && (
                                <Text as="span" color="muted" ms={2}>{formatCalendarDate(source.checked_on, locale)}</Text>
                            )}
                        </DetailRow>
                    ))}
                </DetailCard>
            </Grid>

            <DetailsDialog
                open={editingDetails}
                onClose={() => setEditingDetails(false)}
                details={shown}
                onSave={handleSaveDetails}
                incoming={incoming}
            />
            <DetailsFilePicker
                inputRef={pickerRef}
                label={t('detailsTransfer.importDetails')}
                onText={handleImportText}
                onError={(reason) => failImport(t(reason === "tooLarge" ? 'detailsTransfer.errorTooLarge' : 'detailsTransfer.errorUnreadable'))}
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
