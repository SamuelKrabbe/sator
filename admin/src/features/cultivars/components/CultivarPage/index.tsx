import { useEffect, useState } from "react";
import { Link as RouterLink, useNavigate, useParams } from "react-router-dom";
import { Badge, Box, Button, Flex, Grid, HStack, Input, Link, Stack, Text } from "@chakra-ui/react";
import { MdChevronRight, MdDeleteOutline, MdSearchOff } from "react-icons/md";
import { CardActions, ConfirmDialog, EmptyState, LoadingState } from "@/components/common";
import { AppSelect, toaster } from "@/components/ui";
// Direct path: the layout barrel re-exports AccountSurface, which reaches pages again.
import { usePageHeader } from "@/components/layout/PageHeaderContext";
import {
    type CultivarDetailsRequest,
    type GrowthCycleEnum,
    type LocalizedText,
    cleanDetailsDTO,
    detailsFormError,
    detailsToForm,
    emptyRange,
    useCultivars,
    viewerLanguageText,
} from "@/features/cultivars";
import { CultivarDialog, type CultivarSubmitData } from "@/features/cultivars/components/CultivarDialog";
import { type DictKey, useLanguage } from "@/i18n";
import { ApiError } from "@/lib/api";
import {
    DetailCard, DetailRow, FormField, IndicatorRow, RangeField, Value, WholeNumberField,
} from "./cards";
import { formatRange } from "./format";

type CardId = "cycle" | "production" | "indicators" | "usage";

const INDICATORS = [
    ["ind_soil_fertility", "cultivarsDetails.soilFertility"],
    ["ind_digestibility", "cultivarsDetails.digestibility"],
    ["ind_palatability", "cultivarsDetails.palatability"],
    ["ind_drought_tolerance", "cultivarsDetails.droughtTolerance"],
    ["ind_cold_tolerance", "cultivarsDetails.coldTolerance"],
    ["ind_spittlebug_tolerance", "cultivarsDetails.spittlebugTolerance"],
] as const satisfies readonly (readonly [keyof CultivarDetailsRequest, DictKey])[];

const SAVE_ERRORS: Record<string, DictKey> = {
    range_inverted: 'cultivarsDetails.rangeInvertedError',
    integer_required: 'cultivarsDetails.integerRequiredError',
    indicator_out_of_range: 'cultivarsDetails.indicatorOutOfRangeError',
    rainfall_negative: 'cultivarsDetails.rainfallNegativeError',
};

// A bare string is a pre-i18n record, which was always typed in Portuguese.
function sourceLanguage(value: LocalizedText | string | null | undefined): string | null {
    if (!value) return null;
    return (typeof value === "string" ? "pt" : value.source_lang).toUpperCase();
}

export function CultivarPage() {
    usePageHeader('pageTitles.cultivars');
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { t, language } = useLanguage();
    const {
        cultivars, isLoading, details, isDetailsLoading, error, saveDetails, setCultivarId, update, remove,
    } = useCultivars();
    const cultivar = cultivars.find((c) => c.id === id) ?? null;

    const [editing, setEditing] = useState<CardId | null>(null);
    const [form, setForm] = useState<CultivarDetailsRequest>(() => detailsToForm(null));
    const [saving, setSaving] = useState(false);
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
    const formError = detailsFormError(form);

    const startEditing = (card: CardId) => {
        setForm(detailsToForm(shown));
        setEditing(card);
    };
    const set = <K extends keyof CultivarDetailsRequest>(key: K, value: CultivarDetailsRequest[K]) =>
        setForm((f) => ({ ...f, [key]: value }));

    const handleSave = async () => {
        setSaving(true);
        try {
            await saveDetails(cleanDetailsDTO(form, detailsToForm(shown)));
            setEditing(null);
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
        } finally {
            setSaving(false);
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

    const card = (id: CardId) => ({
        isEditing: editing === id,
        isLocked: editing !== null || isDetailsLoading,
        isSaving: saving,
        canSave: formError === null,
        onEdit: () => startEditing(id),
        onCancel: () => setEditing(null),
        onSave: handleSave,
    });

    const cycleLabel = shown?.growth_cycle
        ? t(shown.growth_cycle === "perene" ? 'cultivarsDetails.perennial' : 'cultivarsDetails.annual')
        : null;

    return (
        <Stack gap={6} maxW="6xl" mx="auto" w="full">
            <Stack gap={2}>
                <HStack as="nav" aria-label={t('cultivarPage.breadcrumbAria')} gap={1} color="muted" textStyle="bodySm">
                    <Link asChild color="primary">
                        <RouterLink to="/cultivars">{t('pageTitles.cultivars')}</RouterLink>
                    </Link>
                    <MdChevronRight aria-hidden="true" />
                    <Text as="span" aria-current="page" truncate>{cultivar.name}</Text>
                </HStack>
                {/* Wraps rather than shrinks: at 360px the actions squeezed the species to one word a line. */}
                <Flex align="flex-start" gap={3} flexWrap="wrap">
                    <Stack gap={1} flex="1 1 16rem" minW={0}>
                        <Text as="h2" textStyle="sectionTitle" color="text" translate="no">{cultivar.name}</Text>
                        <HStack gap={2} flexWrap="wrap">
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
                        </HStack>
                    </Stack>
                    <HStack gap={0} flexShrink={0}>
                        <Button
                            size="sm" variant="outline" borderColor="outline" color="primary" textStyle="label"
                            onClick={() => setIdentityOpen(true)}
                        >
                            {t('cultivarPage.editCultivar')}
                        </Button>
                        <CardActions
                            actions={[{
                                key: "delete",
                                label: t('cultivars.deleteAria'),
                                icon: <MdDeleteOutline />,
                                destructive: true,
                                onSelect: () => setConfirmingDelete(true),
                            }]}
                        />
                    </HStack>
                </Flex>
            </Stack>

            <Grid templateColumns={{ base: "1fr", lg: "repeat(2, minmax(0, 1fr))" }} gap={6} alignItems="start">
                <Stack gap={6}>
                    <DetailCard
                        title={t('cultivarPage.cycleCard')}
                        {...card("cycle")}
                        form={<>
                            <FormField label={t('cultivarsDetails.growthCycle')}>
                                <AppSelect
                                    w="full"
                                    label={t('cultivarsDetails.growthCycle')}
                                    placeholder={t('cultivarsDetails.selectPlaceholder')}
                                    emptyOptionLabel={t('cultivarsDetails.selectPlaceholder')}
                                    value={form.growth_cycle ?? ""}
                                    onValueChange={(value) => set("growth_cycle", (value || null) as GrowthCycleEnum | null)}
                                    options={[
                                        { value: "perene", label: t('cultivarsDetails.perennial') },
                                        { value: "anual", label: t('cultivarsDetails.annual') },
                                    ]}
                                />
                            </FormField>
                            <RangeField label={t('cultivarsDetails.height')} unit="cm"
                                value={form.height_cm ?? emptyRange()} onChange={(v) => set("height_cm", v)} />
                            <RangeField label={t('cultivarsDetails.sowingDepth')} unit="cm"
                                value={form.sowing_depth_cm ?? emptyRange()} onChange={(v) => set("sowing_depth_cm", v)} />
                            <WholeNumberField label={t('cultivarsDetails.minRainfall')} unit="mm"
                                value={form.rainfall_min_mm ?? null} onChange={(v) => set("rainfall_min_mm", v)} />
                        </>}
                    >
                        <DetailRow label={t('cultivarsDetails.growthCycle')}><Value value={cycleLabel} /></DetailRow>
                        <DetailRow label={t('cultivarsDetails.height')}><Value value={formatRange(shown?.height_cm)} unit="cm" /></DetailRow>
                        <DetailRow label={t('cultivarsDetails.sowingDepth')}><Value value={formatRange(shown?.sowing_depth_cm)} unit="cm" /></DetailRow>
                        <DetailRow label={t('cultivarsDetails.minRainfall')}>
                            <Value value={shown?.rainfall_min_mm != null ? String(shown.rainfall_min_mm) : null} unit="mm" />
                        </DetailRow>
                    </DetailCard>

                    <DetailCard
                        title={t('cultivarPage.productionCard')}
                        {...card("production")}
                        form={<>
                            <RangeField label={t('cultivarsDetails.forageProduction')} unit={t('cultivarPage.forageUnit')}
                                value={form.forage_production_ton_ms_ha_year ?? emptyRange()}
                                onChange={(v) => set("forage_production_ton_ms_ha_year", v)} />
                            <RangeField label={t('cultivarsDetails.protein')} unit="%"
                                value={form.dry_matter_protein_percent ?? emptyRange()}
                                onChange={(v) => set("dry_matter_protein_percent", v)} />
                        </>}
                    >
                        <DetailRow label={t('cultivarsDetails.forageProduction')}>
                            <Value value={formatRange(shown?.forage_production_ton_ms_ha_year)} unit={t('cultivarPage.forageUnit')} />
                        </DetailRow>
                        <DetailRow label={t('cultivarsDetails.protein')}>
                            <Value value={formatRange(shown?.dry_matter_protein_percent)} unit="%" />
                        </DetailRow>
                    </DetailCard>
                </Stack>

                <Stack gap={6}>
                    <DetailCard
                        title={t('cultivarPage.indicatorsCard')}
                        {...card("indicators")}
                        form={<>
                            {INDICATORS.map(([key, label]) => (
                                <WholeNumberField key={key} label={t(label)} max={20}
                                    value={(form[key] as number | null | undefined) ?? null}
                                    onChange={(v) => set(key, v)} />
                            ))}
                        </>}
                    >
                        {INDICATORS.map(([key, label]) => (
                            <IndicatorRow key={key} label={t(label)} value={shown?.[key] as number | null | undefined} />
                        ))}
                    </DetailCard>

                    <DetailCard
                        title={t('cultivarPage.usageCard')}
                        {...card("usage")}
                        form={<>
                            <FormField label={t('cultivarsDetails.growthForm')} hint={t('cultivarPage.translateHint')}>
                                <Input size="sm" borderRadius="control" aria-label={t('cultivarsDetails.growthForm')}
                                    value={form.growth_form ?? ""} onChange={(e) => set("growth_form", e.target.value)} />
                            </FormField>
                            <FormField label={t('cultivarsDetails.usage')} hint={t('cultivarPage.translateHint')}>
                                <Input size="sm" borderRadius="control" aria-label={t('cultivarsDetails.usage')}
                                    value={form.usage ?? ""} onChange={(e) => set("usage", e.target.value)} />
                            </FormField>
                        </>}
                    >
                        {([["growth_form", 'cultivarsDetails.growthForm'], ["usage", 'cultivarsDetails.usage']] as const).map(([key, label]) => {
                            const lang = sourceLanguage(shown?.[key]);
                            return (
                                <DetailRow key={key} label={t(label)}>
                                    <Value value={viewerLanguageText(shown?.[key], language)} />
                                    {lang && (
                                        <Box textStyle="bodySm" color="muted">{t('cultivarPage.writtenIn', { lang })}</Box>
                                    )}
                                </DetailRow>
                            );
                        })}
                    </DetailCard>
                </Stack>
            </Grid>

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
