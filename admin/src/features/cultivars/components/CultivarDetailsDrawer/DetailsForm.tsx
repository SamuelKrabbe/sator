import { Flex, Input, Text } from "@chakra-ui/react";
import { AppSelect } from "@/components/ui";
import { Section, Field, RangeInput, IndicatorInput } from "./primitives";
import {
  type CultivarDetailsRequest,
  type DetailsFormErrorKey,
  type GrowthCycleEnum,
  type NumericRange,
  emptyRange,
} from "@/features/cultivars";
import { useLanguage } from "@/i18n";

interface Props {
    form: CultivarDetailsRequest;
    onChange: (form: CultivarDetailsRequest) => void;
    error?: DetailsFormErrorKey | null;
}

export function DetailsForm({ form, onChange, error }: Props) {
    const { t } = useLanguage();
    const set = <K extends keyof CultivarDetailsRequest>(key: K, val: CultivarDetailsRequest[K]) =>
        onChange({ ...form, [key]: val });

    const setRange = (key: keyof CultivarDetailsRequest, val: NumericRange) =>
        onChange({ ...form, [key]: val });

    return (
        <Flex direction="column" gap={8}>
            <Section title={t('cultivarsDetails.sectionGeneral')}>
                <Field label={t('cultivarsDetails.growthForm')}>
                    <Input size="sm" borderRadius="control" value={form.growth_form ?? ""}
                        aria-label={t('cultivarsDetails.growthForm')}
                        onChange={(e) => set("growth_form", e.target.value)} />
                </Field>
                <Field label={t('cultivarsDetails.usage')}>
                    <Input size="sm" borderRadius="control" value={form.usage ?? ""}
                        aria-label={t('cultivarsDetails.usage')}
                        onChange={(e) => set("usage", e.target.value)} />
                </Field>
                <Field label={t('cultivarsDetails.growthCycle')}>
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
                </Field>
                <Field label={t('cultivarsDetails.minRainfallMm')}>
                    <Input size="sm" borderRadius="control" type="number" step={1} min={0} value={form.rainfall_min_mm ?? ""}
                        aria-label={t('cultivarsDetails.minRainfallMm')}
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

            {error && (
                <Text role="alert" textStyle="bodySm" color="danger">
                    {t(`cultivarsDetails.${error}`)}
                </Text>
            )}
        </Flex>
    );
}
