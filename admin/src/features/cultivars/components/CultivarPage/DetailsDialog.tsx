import { Box, Button, HStack, IconButton, Input, Stack, Text, useBreakpointValue } from "@chakra-ui/react";
import { useState } from "react";
import { MdAdd, MdArrowDownward, MdArrowUpward, MdDeleteOutline } from "react-icons/md";
import { FormDialog, FormField, useFieldErrors } from "@/components/common";
import { AppSelect } from "@/components/ui";
import {
    type CultivarDetailsRequest,
    type CultivarDetailsResponse,
    type DetailsErrorField,
    type DetailsField,
    type DetailsForm,
    type DetailsSource,
    type GrowthCycleEnum,
    type PastoCertoReadResult,
    type Propagation,
    type RangeKey,
    type SourceType,
    CULTIVAR_USES,
    RANGE_KEYS,
    SCALE_STEPS,
    SOURCES_MAX,
    SOURCE_TITLE_MAX,
    applyFileDetails,
    applyPastoCertoRead,
    cleanDetailsDTO,
    detailsFieldErrors,
    detailsToForm,
    sourceErrorKey,
    todayISO,
} from "@/features/cultivars";
import { useLanguage } from "@/i18n";
import { touchTarget } from "@/theme/density";
import { ChipGroup, RangeInput, SegmentedChoice } from "./cards";
import { GROUPS, type GroupId, RANGES, SCALE_LABELS, SCALE_STEP_LABELS, SOURCE_LABELS, USE_LABELS } from "./fields";
import { PastoCertoFill } from "./PastoCertoFill";

interface Props {
    open: boolean;
    onClose: () => void;
    details: CultivarDetailsResponse | null;
    /** Rejeita depois que a página mostrou a falha em toast; o formulário fica aberto. */
    onSave: (dto: CultivarDetailsRequest) => Promise<void>;
    /** Valores lidos de arquivo, aplicados sobre o registro ao abrir o formulário; só Salvar grava. */
    incoming?: IncomingDetails | null;
}

export interface IncomingDetails {
    details: Partial<CultivarDetailsRequest>;
    /** O nome da própria entrada quando não é o desta cultivar. */
    sourceName: string | null;
}

type Origin = "file" | "pastoCerto";

function FormGroup({ title, collapsed, onExpand, children }: {
    title: string;
    collapsed?: boolean;
    onExpand?: () => void;
    children: React.ReactNode;
}) {
    const { t } = useLanguage();
    return (
        <Box as="section" aria-label={title}>
            <HStack justify="space-between" gap={2} mb={collapsed ? 0 : 3}>
                <Text as="h3" textStyle="cardTitle" color="text">{title}</Text>
                {collapsed && (
                    <HStack gap={2}>
                        <Text textStyle="bodySm" color="muted">{t('cultivarPage.groupUnused')}</Text>
                        <Button type="button" size="sm" variant="ghost" color="primary" aria-expanded={false} onClick={onExpand}>
                            {t('cultivarPage.showGroup')}
                        </Button>
                    </HStack>
                )}
            </HStack>
            {!collapsed && <Stack gap={4}>{children}</Stack>}
        </Box>
    );
}

export function DetailsDialog({ open, onClose, details, onSave, incoming = null }: Props) {
    const { t } = useLanguage();
    // O preenchimento é tarefa de desktop: o celular não tem jeito cômodo de copiar um link de um lado a outro.
    const canFill = useBreakpointValue({ base: false, lg: true }, { ssr: false }) ?? false;
    const [form, setForm] = useState<DetailsForm>(() => detailsToForm(details));
    const [marks, setMarks] = useState<ReadonlyMap<DetailsField, Origin>>(() => new Map());
    const [banner, setBanner] = useState<IncomingDetails | null>(null);
    const [expanded, setExpanded] = useState<ReadonlySet<GroupId>>(() => new Set());
    const [saving, setSaving] = useState(false);
    const [opening, setOpening] = useState(0);

    const errors = detailsFieldErrors(form);
    const message = (key: DetailsErrorField) => {
        const error = errors[key];
        return error ? t(`cultivarsDetails.${error}`) : null;
    };
    // Erros de entrada são indexados por posição, então mover ou remover pode mostrar um no vizinho até ser corrigido.
    const { errorFor, touch, reset, validate } = useFieldErrors<DetailsErrorField>({
        ...(Object.fromEntries(RANGE_KEYS.map((k) => [k, message(k)])) as Record<RangeKey, string | null>),
        ...Object.fromEntries(
            form.sources.flatMap((_, i) => (["url", "title"] as const).map((part) => [sourceErrorKey(i, part), message(sourceErrorKey(i, part))])),
        ),
        sources: message("sources"),
    });

    // Carregado só ao abrir: uma sincronização no meio da edição não pode apagar o que a equipe digitou.
    const [prevOpen, setPrevOpen] = useState(open);
    if (open !== prevOpen) {
        setPrevOpen(open);
        if (open) {
            const base = detailsToForm(details);
            const applied = incoming ? applyFileDetails(base, incoming.details) : null;
            setForm(applied?.form ?? base);
            setMarks(new Map([...(applied?.filled ?? [])].map((k) => [k, "file"] as const)));
            setBanner(incoming);
            setExpanded(new Set());
            setOpening((n) => n + 1);
            reset();
        }
    }

    const set = <K extends DetailsField>(key: K, value: DetailsForm[K]) => {
        setForm((f) => ({ ...f, [key]: value }));
        setMarks((prev) => {
            if (!prev.has(key)) return prev;
            const next = new Map(prev);
            next.delete(key);
            return next;
        });
    };
    const editSource = (index: number, patch: Partial<DetailsSource>) =>
        set("sources", form.sources.map((s, i) => (i === index ? { ...s, ...patch } : s)));
    const moveSource = (index: number, by: -1 | 1) => {
        const next = [...form.sources];
        [next[index], next[index + by]] = [next[index + by], next[index]];
        set("sources", next);
    };
    const note = (key: DetailsField) => {
        const origin = marks.get(key);
        if (!origin) return null;
        return t(origin === "file" ? 'detailsTransfer.fromFile' : 'pastoCerto.fromPage');
    };

    const handleRead = (result: PastoCertoReadResult) => {
        const applied = applyPastoCertoRead(form, result);
        // A marca de arquivo só sobrevive onde o preenchimento da página não mexeu no valor.
        const next = new Map<DetailsField, Origin>();
        for (const [key, origin] of marks) {
            if (JSON.stringify(form[key]) === JSON.stringify(applied.form[key])) next.set(key, origin);
        }
        for (const key of applied.filled) next.set(key, "pastoCerto");
        setForm(applied.form);
        setMarks(next);
    };

    const handleSubmit = async () => {
        if (!validate()) return false;
        setSaving(true);
        try {
            await onSave(cleanDetailsDTO(form));
            onClose();
        } catch {
            // A página já disse o motivo em toast; o formulário fica aberto para o que foi digitado sobreviver.
        } finally {
            setSaving(false);
        }
    };

    const scaleOptions = SCALE_STEPS.map((step) => ({ value: step as number, label: t(SCALE_STEP_LABELS[step]) }));
    const isGroupOpen = (g: (typeof GROUPS)[number]) =>
        !g.use
        || form.uses.includes(g.use)
        || expanded.has(g.id)
        || (g.scales ?? []).some((k) => form[k] != null)
        || (g.ranges ?? []).some((k) => form[k].lower != null || form[k].upper != null);

    return (
        <FormDialog
            open={open}
            onClose={onClose}
            title={t('cultivarPage.editDetails')}
            confirmLabel={t('common.save')}
            onSubmit={handleSubmit}
            isSubmitting={saving}
            wide
        >
            <Stack gap={6}>
                {banner && (
                    <Text textStyle="body" color="primary" role="status">
                        {banner.sourceName ? t('detailsTransfer.bannerOther', { name: banner.sourceName }) : t('detailsTransfer.bannerSame')}
                    </Text>
                )}
                {canFill && <PastoCertoFill key={opening} onRead={handleRead} />}

                <FormGroup title={t('cultivarPage.summaryCard')}>
                    <ChipGroup
                        label={t('cultivarsDetails.uses')}
                        options={CULTIVAR_USES.map((u) => ({ value: u, label: t(USE_LABELS[u]) }))}
                        value={form.uses}
                        onChange={(v) => set("uses", CULTIVAR_USES.filter((u) => v.includes(u)))}
                        note={note("uses")}
                    />
                    <SegmentedChoice<GrowthCycleEnum>
                        label={t('cultivarsDetails.growthCycle')}
                        options={[
                            { value: "perene", label: t('cultivarsDetails.perennial') },
                            { value: "anual", label: t('cultivarsDetails.annual') },
                        ]}
                        value={form.growth_cycle}
                        onChange={(v) => set("growth_cycle", v)}
                        note={note("growth_cycle")}
                    />
                    <SegmentedChoice<Propagation>
                        label={t('cultivarsDetails.propagation')}
                        options={[
                            { value: "seed", label: t('cultivarsDetails.seed') },
                            { value: "seedlings", label: t('cultivarsDetails.seedlings') },
                        ]}
                        value={form.propagation}
                        onChange={(v) => set("propagation", v)}
                        note={note("propagation")}
                    />
                </FormGroup>

                {GROUPS.map((g) => (
                    <FormGroup
                        key={g.id}
                        title={t(g.title)}
                        collapsed={!isGroupOpen(g)}
                        onExpand={() => setExpanded((prev) => new Set(prev).add(g.id))}
                    >
                        {g.id === "fit" && <Text textStyle="bodySm" color="muted" mt={-2}>{t('cultivarPage.clearScaleHint')}</Text>}
                        {g.scales?.map((key) => (
                            <SegmentedChoice<number>
                                key={key}
                                label={t(SCALE_LABELS[key])}
                                options={scaleOptions}
                                value={form[key]}
                                onChange={(v) => set(key, v)}
                                note={note(key)}
                            />
                        ))}
                        {g.ranges?.map((key) => (
                            <RangeInput
                                key={key}
                                label={t(RANGES[key].label)}
                                unit={t(RANGES[key].unit)}
                                hint={RANGES[key].seasonal ? t('cultivarPage.seasonalHint') : undefined}
                                value={form[key]}
                                error={errorFor(key)}
                                note={note(key)}
                                onChange={(v) => set(key, v)}
                                onBlur={() => touch(key)}
                            />
                        ))}
                    </FormGroup>
                ))}

                <FormGroup title={t('cultivarPage.sourceCard')}>
                    {note("sources") && <Text textStyle="bodySm" color="primary" mt={-2}>{note("sources")}</Text>}
                    {form.sources.length === 0 && <Text textStyle="body" color="muted">{t('cultivarsDetails.noSources')}</Text>}
                    {form.sources.map((source, i) => {
                        const n = i + 1;
                        const iconButton = { size: "xs", ...touchTarget("xs"), variant: "ghost", color: "muted", borderRadius: "control" } as const;
                        return (
                            <Stack
                                key={i}
                                role="group"
                                aria-label={t('cultivarsDetails.sourceEntry', { n })}
                                gap={3}
                                p={3}
                                border="1px solid"
                                borderColor="border"
                                borderRadius="surface"
                            >
                                <HStack justify="space-between" gap={2}>
                                    <Text textStyle="label" color="text">{t('cultivarsDetails.sourceEntry', { n })}</Text>
                                    <HStack gap={1}>
                                        <IconButton
                                            {...iconButton}
                                            aria-label={t('cultivarsDetails.moveSourceUp', { n })}
                                            disabled={i === 0}
                                            onClick={() => moveSource(i, -1)}
                                        >
                                            <MdArrowUpward />
                                        </IconButton>
                                        <IconButton
                                            {...iconButton}
                                            aria-label={t('cultivarsDetails.moveSourceDown', { n })}
                                            disabled={i === form.sources.length - 1}
                                            onClick={() => moveSource(i, 1)}
                                        >
                                            <MdArrowDownward />
                                        </IconButton>
                                        <IconButton
                                            {...iconButton}
                                            aria-label={t('cultivarsDetails.removeSource', { n })}
                                            onClick={() => set("sources", form.sources.filter((_, k) => k !== i))}
                                        >
                                            <MdDeleteOutline />
                                        </IconButton>
                                    </HStack>
                                </HStack>
                                <Stack gap={1}>
                                    <Text textStyle="label" color="muted">{t('cultivarsDetails.sourceType')}</Text>
                                    <AppSelect
                                        label={t('cultivarsDetails.sourceType')}
                                        placeholder={t('cultivarsDetails.selectPlaceholder')}
                                        value={source.type}
                                        onValueChange={(v) => v && editSource(i, { type: v as SourceType })}
                                        options={(Object.keys(SOURCE_LABELS) as SourceType[]).map((s) => ({ value: s, label: t(SOURCE_LABELS[s]) }))}
                                    />
                                </Stack>
                                <FormField
                                    label={t('cultivarsDetails.sourceTitle')}
                                    errorText={errorFor(sourceErrorKey(i, "title"))}
                                    counter={{ length: [...(source.title ?? "")].length, max: SOURCE_TITLE_MAX }}
                                >
                                    <Input
                                        value={source.title ?? ""}
                                        onChange={(e) => editSource(i, { title: e.target.value || null })}
                                        onBlur={() => touch(sourceErrorKey(i, "title"))}
                                    />
                                </FormField>
                                <FormField label={t('cultivarsDetails.sourceUrl')} errorText={errorFor(sourceErrorKey(i, "url"))}>
                                    <Input
                                        type="url"
                                        value={source.url ?? ""}
                                        onChange={(e) => editSource(i, { url: e.target.value || null })}
                                        onBlur={() => touch(sourceErrorKey(i, "url"))}
                                    />
                                </FormField>
                                <FormField label={t('cultivarsDetails.sourceCheckedOn')}>
                                    <Input
                                        type="date"
                                        value={source.checked_on ?? ""}
                                        onChange={(e) => editSource(i, { checked_on: e.target.value || null })}
                                    />
                                </FormField>
                            </Stack>
                        );
                    })}
                    <Stack gap={1} align="start">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            borderColor="outline"
                            color="primary"
                            disabled={form.sources.length >= SOURCES_MAX}
                            onClick={() => set("sources", [...form.sources, { type: "other", title: null, url: null, checked_on: todayISO() }])}
                        >
                            <MdAdd aria-hidden="true" />
                            {t('cultivarsDetails.addSource')}
                        </Button>
                        {message("sources") && <Text textStyle="bodySm" color="danger">{message("sources")}</Text>}
                    </Stack>
                </FormGroup>
            </Stack>
        </FormDialog>
    );
}
