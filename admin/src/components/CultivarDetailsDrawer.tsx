import { useState, useEffect } from "react";
import {
    Box, Flex, Text, Button, HStack, Input,
    Grid, GridItem, Spinner,
} from "@chakra-ui/react";
import { useCultivarDetails } from "@/hooks/cultivarDetails";
import { toaster } from "@/components/ui/toaster";
import type { Cultivar, CultivarDetails, CultivarDetailsDTO, GrowthCycleEnum, NumericRange } from "@/types";

interface Props {
    cultivar: Cultivar | null;
    open: boolean;
    onClose: () => void;
}

const emptyRange = (): NumericRange => ({
    lower: null,
    upper: null,
    lower_type: "inclusive",
    upper_type: "inclusive",
});

const emptyForm = (): CultivarDetailsDTO => ({
    growth_form: null,
    height_cm: emptyRange(),
    usage: null,
    rainfall_min_mm: null,
    dry_matter_protein_percent: emptyRange(),
    sowing_depth_cm: emptyRange(),
    growth_cycle: null,
    forage_production_ton_ms_ha_year: emptyRange(),
    ind_soil_fertility: null,
    ind_digestibility: null,
    ind_palatability: null,
    ind_drought_tolerance: null,
    ind_cold_tolerance: null,
    ind_spittlebug_tolerance: null,
});

function detailsToForm(d: ReturnType<typeof useCultivarDetails>["details"]): CultivarDetailsDTO {
    if (!d) return emptyForm();
    return {
        growth_form: d.growth_form ?? null,
        height_cm: d.height_cm ?? emptyRange(),
        usage: d.usage ?? null,
        rainfall_min_mm: d.rainfall_min_mm ?? null,
        dry_matter_protein_percent: d.dry_matter_protein_percent ?? emptyRange(),
        sowing_depth_cm: d.sowing_depth_cm ?? emptyRange(),
        growth_cycle: d.growth_cycle ?? null,
        forage_production_ton_ms_ha_year: d.forage_production_ton_ms_ha_year ?? emptyRange(),
        ind_soil_fertility: d.ind_soil_fertility ?? null,
        ind_digestibility: d.ind_digestibility ?? null,
        ind_palatability: d.ind_palatability ?? null,
        ind_drought_tolerance: d.ind_drought_tolerance ?? null,
        ind_cold_tolerance: d.ind_cold_tolerance ?? null,
        ind_spittlebug_tolerance: d.ind_spittlebug_tolerance ?? null,
    };
}

function FieldLabel({ children }: { children: React.ReactNode }) {
    return <Text fontSize="xs" color="muted" fontWeight="600" textTransform="uppercase" mb={1}>{children}</Text>;
}

function FieldValue({ children }: { children: React.ReactNode }) {
    return <Text fontSize="sm" color="text">{children ?? "—"}</Text>;
}

function RangeDisplay({ range, unit }: { range?: NumericRange | null; unit?: string }) {
    if (!range) return <Text fontSize="sm" color="text">—</Text>;
    const lo = range.lower ?? "?";
    const hi = range.upper ?? "?";
    const u = unit ? ` ${unit}` : "";
    return <Text fontSize="sm" color="text">{lo}{u} – {hi}{u}</Text>;
}

function RangeInput({
    value,
    onChange,
    unit,
}: {
    value: NumericRange;
    onChange: (v: NumericRange) => void;
    unit?: string;
}) {
    return (
        <HStack gap={2}>
            <Input
                size="sm"
                placeholder={`Min${unit ? ` (${unit})` : ""}`}
                value={value.lower ?? ""}
                onChange={(e) => onChange({ ...value, lower: e.target.value || null })}
            />
            <Text color="muted">–</Text>
            <Input
                size="sm"
                placeholder={`Max${unit ? ` (${unit})` : ""}`}
                value={value.upper ?? ""}
                onChange={(e) => onChange({ ...value, upper: e.target.value || null })}
            />
        </HStack>
    );
}

function IndicatorDisplay({ value, label }: { value?: number | null; label: string }) {
    const val = value ?? 0;
    return (
        <Box>
            <Flex justify="space-between" mb={1}>
                <Text fontSize="xs" color="muted" fontWeight="600" textTransform="uppercase">{label}</Text>
                <Text fontSize="xs" color="muted">{val}/20</Text>
            </Flex>
            <Box bg="border" borderRadius="full" h="6px" w="full">
                <Box bg="pasture.500" borderRadius="full" h="6px" w={`${(val / 20) * 100}%`} />
            </Box>
        </Box>
    );
}

function IndicatorInput({
    label,
    value,
    onChange,
}: {
    label: string;
    value: number | null;
    onChange: (v: number | null) => void;
}) {
    return (
        <Box>
            <Flex justify="space-between" mb={1}>
                <Text fontSize="xs" color="muted" fontWeight="600" textTransform="uppercase">{label}</Text>
                <Text fontSize="xs" color="muted">{value ?? 0}/20</Text>
            </Flex>
            <Input
                size="sm"
                type="number"
                min={0}
                max={20}
                value={value ?? ""}
                onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
            />
        </Box>
    );
}

function cleanDTO(form: CultivarDetailsDTO): CultivarDetailsDTO {
    const cleanRange = (r: NumericRange | null | undefined) =>
        r?.lower == null && r?.upper == null ? null : r;

    return {
        ...form,
        height_cm: cleanRange(form.height_cm),
        dry_matter_protein_percent: cleanRange(form.dry_matter_protein_percent),
        sowing_depth_cm: cleanRange(form.sowing_depth_cm),
        forage_production_ton_ms_ha_year: cleanRange(form.forage_production_ton_ms_ha_year),
    };
}

export function CultivarDetailsDrawer({ cultivar, open, onClose }: Props) {
    const { details, isLoading, error, save } = useCultivarDetails(cultivar?.id ?? null);
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState<CultivarDetailsDTO>(emptyForm());
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) {
            setEditing(false);
        }
    }, [open]);

    useEffect(() => {
        if (!isLoading) {
            setForm(detailsToForm(details));
        }
    }, [details, isLoading]);

    const handleSave = async () => {
        setSaving(true);
        try {
            await save(cleanDTO(form));
            setEditing(false);
            toaster.create({
                title: "Detalhes salvos com sucesso.",
                type: "success",
                duration: 3000,
            });
        } catch {
            toaster.create({
                title: "Erro ao salvar detalhes.",
                description: "Tente novamente.",
                type: "error",
                duration: 4000,
            });
        } finally {
            setSaving(false);
        }
    };

    const setRange = (key: keyof CultivarDetailsDTO, val: NumericRange) => {
        setForm((f) => ({ ...f, [key]: val }));
    };

    if (!open || !cultivar) return null;

    return (
        <>
            {/* Drawer */}
            <Box
                position="fixed" top={0} right={0} bottom={0}
                w="420px" bg="surface" zIndex={101}
                borderLeft="1px solid" borderColor="border"
                shadow="xl" display="flex" flexDir="column"
            >
                {/* Header */}
                <Flex px={6} py={5} justify="space-between" align="center" borderBottom="1px solid" borderColor="border">
                    <Box>
                        <Text fontWeight="700" fontSize="lg" color="text">{cultivar.name}</Text>
                        <Text fontSize="xs" color="muted">Detalhes do cultivar</Text>
                    </Box>
                    <HStack gap={2}>
                        {!editing && (
                            <Button
                                size="sm" bg="pasture.100" color="pasture.800"
                                borderRadius="full" px={4} fontWeight="600"
                                _hover={{ bg: "pasture.200" }}
                                onClick={() => setEditing(true)}
                            >
                                Editar
                            </Button>
                        )}
                        <Button size="sm" variant="ghost" color="muted" onClick={onClose}>✕</Button>
                    </HStack>
                </Flex>

                {/* Body */}
                <Box flex={1} overflowY="auto" px={6} py={5}>
                    {isLoading ? (
                        <Flex justify="center" align="center" h="100px">
                            <Spinner />
                        </Flex>
                    ) : error && !editing ? (
                        <Flex direction="column" align="center" gap={3} py={8}>
                            <Text color="muted" fontSize="sm">Nenhum detalhe cadastrado.</Text>
                            <Button
                                size="sm" bg="pasture.100" color="pasture.800"
                                borderRadius="full" px={4} fontWeight="600"
                                _hover={{ bg: "pasture.200" }}
                                onClick={() => setEditing(true)}
                            >
                                Adicionar detalhes
                            </Button>
                        </Flex>
                    ) : editing ? (
                        <Flex direction="column" gap={5}>
                            <Section title="Geral">
                                <Field label="Forma de crescimento">
                                    <Input size="sm" value={form.growth_form ?? ""} onChange={(e) => setForm((f) => ({ ...f, growth_form: e.target.value || null }))} />
                                </Field>
                                <Field label="Uso">
                                    <Input size="sm" value={form.usage ?? ""} onChange={(e) => setForm((f) => ({ ...f, usage: e.target.value || null }))} />
                                </Field>
                                <Field label="Ciclo de crescimento">
                                    <select
                                        value={typeof form.growth_cycle === "string" ? form.growth_cycle : form.growth_cycle ?? ""}
                                        onChange={(e) => setForm((f) => ({ ...f, growth_cycle: (e.target.value || null) as GrowthCycleEnum | null }))}
                                        style={{ width: "100%", padding: "4px 8px", fontSize: "14px", borderRadius: "6px", border: "1px solid var(--chakra-colors-border)" }}
                                    >
                                        <option value="">— Selecionar —</option>
                                        <option value="perene">Perene</option>
                                        <option value="anual">Anual</option>
                                    </select>
                                </Field>
                                <Field label="Pluviosidade mínima (mm)">
                                    <Input size="sm" type="number" value={form.rainfall_min_mm ?? ""} onChange={(e) => setForm((f) => ({ ...f, rainfall_min_mm: e.target.value === "" ? null : Number(e.target.value) }))} />
                                </Field>
                            </Section>

                            <Section title="Medidas">
                                <Field label="Altura (cm)">
                                    <RangeInput value={form.height_cm ?? emptyRange()} onChange={(v) => setRange("height_cm", v)} unit="cm" />
                                </Field>
                                <Field label="Profundidade de semeadura (cm)">
                                    <RangeInput value={form.sowing_depth_cm ?? emptyRange()} onChange={(v) => setRange("sowing_depth_cm", v)} unit="cm" />
                                </Field>
                                <Field label="Proteína na matéria seca (%)">
                                    <RangeInput value={form.dry_matter_protein_percent ?? emptyRange()} onChange={(v) => setRange("dry_matter_protein_percent", v)} unit="%" />
                                </Field>
                                <Field label="Produção de forragem (ton MS/ha/ano)">
                                    <RangeInput value={form.forage_production_ton_ms_ha_year ?? emptyRange()} onChange={(v) => setRange("forage_production_ton_ms_ha_year", v)} />
                                </Field>
                            </Section>

                            <Section title="Indicadores (0–20)">
                                <IndicatorInput label="Fertilidade do solo" value={form.ind_soil_fertility ?? null} onChange={(v) => setForm((f) => ({ ...f, ind_soil_fertility: v }))} />
                                <IndicatorInput label="Digestibilidade" value={form.ind_digestibility ?? null} onChange={(v) => setForm((f) => ({ ...f, ind_digestibility: v }))} />
                                <IndicatorInput label="Palatabilidade" value={form.ind_palatability ?? null} onChange={(v) => setForm((f) => ({ ...f, ind_palatability: v }))} />
                                <IndicatorInput label="Tolerância à seca" value={form.ind_drought_tolerance ?? null} onChange={(v) => setForm((f) => ({ ...f, ind_drought_tolerance: v }))} />
                                <IndicatorInput label="Tolerância ao frio" value={form.ind_cold_tolerance ?? null} onChange={(v) => setForm((f) => ({ ...f, ind_cold_tolerance: v }))} />
                                <IndicatorInput label="Tolerância à cigarrinha" value={form.ind_spittlebug_tolerance ?? null} onChange={(v) => setForm((f) => ({ ...f, ind_spittlebug_tolerance: v }))} />
                            </Section>
                        </Flex>
                    ) : (
                        <Flex direction="column" gap={5}>
                            <Section title="Geral">
                                <Grid templateColumns="1fr 1fr" gap={4}>
                                    <GridItem><FieldLabel>Forma de crescimento</FieldLabel><FieldValue>{details?.growth_form}</FieldValue></GridItem>
                                    <GridItem><FieldLabel>Uso</FieldLabel><FieldValue>{details?.usage}</FieldValue></GridItem>
                                    <GridItem><FieldLabel>Ciclo de crescimento</FieldLabel>
                                        <FieldValue>
                                            {details?.growth_cycle === "perene" ? "Perene" : details?.growth_cycle === "anual" ? "Anual" : null}
                                        </FieldValue>
                                    </GridItem>
                                    <GridItem><FieldLabel>Pluviosidade mínima</FieldLabel><FieldValue>{details?.rainfall_min_mm != null ? `${details.rainfall_min_mm} mm` : null}</FieldValue></GridItem>
                                </Grid>
                            </Section>

                            <Section title="Medidas">
                                <Grid templateColumns="1fr 1fr" gap={4}>
                                    <GridItem><FieldLabel>Altura</FieldLabel><RangeDisplay range={details?.height_cm} unit="cm" /></GridItem>
                                    <GridItem><FieldLabel>Prof. de semeadura</FieldLabel><RangeDisplay range={details?.sowing_depth_cm} unit="cm" /></GridItem>
                                    <GridItem><FieldLabel>Proteína MS</FieldLabel><RangeDisplay range={details?.dry_matter_protein_percent} unit="%" /></GridItem>
                                    <GridItem><FieldLabel>Produção de forragem</FieldLabel><RangeDisplay range={details?.forage_production_ton_ms_ha_year} unit="ton" /></GridItem>
                                </Grid>
                            </Section>

                            <Section title="Indicadores">
                                <Flex direction="column" gap={3}>
                                    <IndicatorDisplay label="Fertilidade do solo" value={details?.ind_soil_fertility} />
                                    <IndicatorDisplay label="Digestibilidade" value={details?.ind_digestibility} />
                                    <IndicatorDisplay label="Palatabilidade" value={details?.ind_palatability} />
                                    <IndicatorDisplay label="Tolerância à seca" value={details?.ind_drought_tolerance} />
                                    <IndicatorDisplay label="Tolerância ao frio" value={details?.ind_cold_tolerance} />
                                    <IndicatorDisplay label="Tolerância à cigarrinha" value={details?.ind_spittlebug_tolerance} />
                                </Flex>
                            </Section>
                        </Flex>
                    )}
                </Box>

                {/* Footer */}
                {editing && (
                    <Flex px={6} py={4} borderTop="1px solid" borderColor="border" gap={3} justify="flex-end">
                        <Button size="sm" variant="ghost" color="muted" onClick={() => { setEditing(false); setForm(detailsToForm(details)); }}>
                            Cancelar
                        </Button>
                        <Button
                            size="sm" bg="pasture.100" color="pasture.800"
                            borderRadius="full" px={5} fontWeight="600"
                            _hover={{ bg: "pasture.200" }}
                            loading={saving}
                            onClick={handleSave}
                        >
                            Salvar
                        </Button>
                    </Flex>
                )}
            </Box>
        </>
    );
}

// Small helpers to avoid repetition
function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <Box>
            <Text fontSize="xs" fontWeight="700" textTransform="uppercase" color="pasture.600" mb={3} letterSpacing="wider">
                {title}
            </Text>
            <Flex direction="column" gap={3}>{children}</Flex>
        </Box>
    );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <Box>
            <Text fontSize="xs" color="muted" fontWeight="600" textTransform="uppercase" mb={1}>{label}</Text>
            {children}
        </Box>
    );
}
