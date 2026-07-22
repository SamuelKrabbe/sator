import { Flex, Input } from "@chakra-ui/react";
import { Section, Field, RangeInput, IndicatorInput } from "./primitives";
import {
  type CultivarDetailsRequest,
  type GrowthCycleEnum,
  type NumericRange,
  emptyRange,
} from "@/features/cultivars";
import { useLanguage } from "@/i18n";

interface Props {
    form: CultivarDetailsRequest;
    onChange: (form: CultivarDetailsRequest) => void;
}

export function DetailsForm({ form, onChange }: Props) {
    const { t } = useLanguage();
    const set = <K extends keyof CultivarDetailsRequest>(key: K, val: CultivarDetailsRequest[K]) =>
        onChange({ ...form, [key]: val });

    const setRange = (key: keyof CultivarDetailsRequest, val: NumericRange) =>
        onChange({ ...form, [key]: val });

    return (
        <Flex direction="column" gap={7}>
            <Section title={t('cultivarsDetails.sectionGeneral')}>
                <Field label={t('cultivarsDetails.growthForm')}>
                    <Input size="sm" borderRadius="md" value={form.growth_form ?? ""}
                        onChange={(e) => set("growth_form", e.target.value || null)} />
                </Field>
                <Field label={t('cultivarsDetails.usage')}>
                    <Input size="sm" borderRadius="md" value={form.usage ?? ""}
                        onChange={(e) => set("usage", e.target.value || null)} />
                </Field>
                <Field label={t('cultivarsDetails.growthCycle')}>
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
                        <option value="">{t('cultivarsDetails.selectPlaceholder')}</option>
                        <option value="perene">{t('cultivarsDetails.perennial')}</option>
                        <option value="anual">{t('cultivarsDetails.annual')}</option>
                    </select>
                </Field>
                <Field label={t('cultivarsDetails.minRainfallMm')}>
                    <Input size="sm" borderRadius="md" type="number" value={form.rainfall_min_mm ?? ""}
                        onChange={(e) => set("rainfall_min_mm", e.target.value === "" ? null : Number(e.target.value))} />
                </Field>
            </Section>

            <Section title={t('cultivarsDetails.sectionMeasures')}>
                <Field label={t('cultivarsDetails.heightCm')}>
                    <RangeInput value={form.height_cm ?? emptyRange()} onChange={(v) => setRange("height_cm", v)} unit="cm" />
                </Field>
                <Field label={t('cultivarsDetails.sowingDepthCm')}>
                    <RangeInput value={form.sowing_depth_cm ?? emptyRange()} onChange={(v) => setRange("sowing_depth_cm", v)} unit="cm" />
                </Field>
                <Field label={t('cultivarsDetails.proteinPercent')}>
                    <RangeInput value={form.dry_matter_protein_percent ?? emptyRange()} onChange={(v) => setRange("dry_matter_protein_percent", v)} unit="%" />
                </Field>
                <Field label={t('cultivarsDetails.forageProductionTon')}>
                    <RangeInput value={form.forage_production_ton_ms_ha_year ?? emptyRange()} onChange={(v) => setRange("forage_production_ton_ms_ha_year", v)} />
                </Field>
            </Section>

            <Section title={t('cultivarsDetails.sectionIndicatorsRange')}>
                <IndicatorInput label={t('cultivarsDetails.soilFertility')} value={form.ind_soil_fertility ?? null} onChange={(v) => set("ind_soil_fertility", v)} />
                <IndicatorInput label={t('cultivarsDetails.digestibility')} value={form.ind_digestibility ?? null} onChange={(v) => set("ind_digestibility", v)} />
                <IndicatorInput label={t('cultivarsDetails.palatability')} value={form.ind_palatability ?? null} onChange={(v) => set("ind_palatability", v)} />
                <IndicatorInput label={t('cultivarsDetails.droughtTolerance')} value={form.ind_drought_tolerance ?? null} onChange={(v) => set("ind_drought_tolerance", v)} />
                <IndicatorInput label={t('cultivarsDetails.coldTolerance')} value={form.ind_cold_tolerance ?? null} onChange={(v) => set("ind_cold_tolerance", v)} />
                <IndicatorInput label={t('cultivarsDetails.spittlebugTolerance')} value={form.ind_spittlebug_tolerance ?? null} onChange={(v) => set("ind_spittlebug_tolerance", v)} />
            </Section>
        </Flex>
    );
}
