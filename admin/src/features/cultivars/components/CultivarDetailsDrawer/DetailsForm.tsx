import { Flex, Input } from "@chakra-ui/react";
import type { CultivarDetailsRequest, GrowthCycleEnum, NumericRange } from "@/features/cultivars/types";
import { emptyRange } from "@/features/cultivars/types";
import { Section, Field, RangeInput, IndicatorInput } from "./primitives";

interface Props {
    form: CultivarDetailsRequest;
    onChange: (form: CultivarDetailsRequest) => void;
}

export function DetailsForm({ form, onChange }: Props) {
    const set = <K extends keyof CultivarDetailsRequest>(key: K, val: CultivarDetailsRequest[K]) =>
        onChange({ ...form, [key]: val });

    const setRange = (key: keyof CultivarDetailsRequest, val: NumericRange) =>
        onChange({ ...form, [key]: val });

    return (
        <Flex direction="column" gap={7}>
            <Section title="Geral">
                <Field label="Forma de crescimento">
                    <Input size="sm" borderRadius="md" value={form.growth_form ?? ""}
                        onChange={(e) => set("growth_form", e.target.value || null)} />
                </Field>
                <Field label="Uso">
                    <Input size="sm" borderRadius="md" value={form.usage ?? ""}
                        onChange={(e) => set("usage", e.target.value || null)} />
                </Field>
                <Field label="Ciclo de crescimento">
                    <select
                        value={form.growth_cycle ?? ""}
                        onChange={(e) => set("growth_cycle", (e.target.value || null) as GrowthCycleEnum | null)}
                        style={{
                            width: "100%", padding: "6px 10px", fontSize: "14px",
                            borderRadius: "8px", border: "1px solid var(--chakra-colors-border)",
                            background: "var(--chakra-colors-surface)", color: "var(--chakra-colors-text)",
                            outline: "none",
                        }}
                    >
                        <option value="">— Selecionar —</option>
                        <option value="perene">Perene</option>
                        <option value="anual">Anual</option>
                    </select>
                </Field>
                <Field label="Pluviosidade mínima (mm)">
                    <Input size="sm" borderRadius="md" type="number" value={form.rainfall_min_mm ?? ""}
                        onChange={(e) => set("rainfall_min_mm", e.target.value === "" ? null : Number(e.target.value))} />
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
                <IndicatorInput label="Fertilidade do solo" value={form.ind_soil_fertility ?? null} onChange={(v) => set("ind_soil_fertility", v)} />
                <IndicatorInput label="Digestibilidade" value={form.ind_digestibility ?? null} onChange={(v) => set("ind_digestibility", v)} />
                <IndicatorInput label="Palatabilidade" value={form.ind_palatability ?? null} onChange={(v) => set("ind_palatability", v)} />
                <IndicatorInput label="Tolerância à seca" value={form.ind_drought_tolerance ?? null} onChange={(v) => set("ind_drought_tolerance", v)} />
                <IndicatorInput label="Tolerância ao frio" value={form.ind_cold_tolerance ?? null} onChange={(v) => set("ind_cold_tolerance", v)} />
                <IndicatorInput label="Tolerância à cigarrinha" value={form.ind_spittlebug_tolerance ?? null} onChange={(v) => set("ind_spittlebug_tolerance", v)} />
            </Section>
        </Flex>
    );
}
