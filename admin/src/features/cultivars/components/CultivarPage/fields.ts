import type { CultivarUse, DetailsSource, RangeKey, ScaleKey } from "@/features/cultivars";
import type { DictKey } from "@/i18n";

export const USE_LABELS: Record<CultivarUse, DictKey> = {
    pastejo: 'cultivarsDetails.usePastejo',
    cobertura_solo: 'cultivarsDetails.useCoberturaSolo',
    integracao: 'cultivarsDetails.useIntegracao',
    feno: 'cultivarsDetails.useFeno',
    silagem: 'cultivarsDetails.useSilagem',
};

export const SOURCE_LABELS: Record<DetailsSource, DictKey> = {
    embrapa: 'cultivarsDetails.sourceEmbrapa',
    unipasto: 'cultivarsDetails.sourceUnipasto',
    other: 'cultivarsDetails.sourceOther',
};

export const SCALE_LABELS: Record<ScaleKey, DictKey> = {
    fertility_requirement: 'cultivarsDetails.fertilityRequirement',
    drought_tolerance: 'cultivarsDetails.droughtTolerance',
    waterlogging_tolerance: 'cultivarsDetails.waterloggingTolerance',
    cold_tolerance: 'cultivarsDetails.coldTolerance',
    spittlebug_resistance: 'cultivarsDetails.spittlebugResistance',
    ground_cover_speed: 'cultivarsDetails.groundCoverSpeed',
    desiccation_ease: 'cultivarsDetails.desiccationEase',
    shade_tolerance: 'cultivarsDetails.shadeTolerance',
    intercropping_ease: 'cultivarsDetails.intercroppingEase',
};

export const SCALE_STEP_LABELS: Record<number, DictKey> = {
    1: 'cultivarsDetails.scale1',
    2: 'cultivarsDetails.scale2',
    3: 'cultivarsDetails.scale3',
    4: 'cultivarsDetails.scale4',
    5: 'cultivarsDetails.scale5',
};

// Seasonal ranges run from the dry-season low to the wet-season high, as Pasto Certo pairs them.
export const RANGES: Record<RangeKey, { label: DictKey; unit: DictKey; seasonal?: boolean }> = {
    dm_yield_t_ha_year: { label: 'cultivarsDetails.dmYield', unit: 'cultivarsDetails.unitDmYield' },
    crude_protein_pct: { label: 'cultivarsDetails.crudeProtein', unit: 'cultivarsDetails.unitProtein', seasonal: true },
    stocking_rate_ua_ha: { label: 'cultivarsDetails.stockingRate', unit: 'cultivarsDetails.unitStocking', seasonal: true },
    daily_gain_g: { label: 'cultivarsDetails.dailyGain', unit: 'cultivarsDetails.unitGain', seasonal: true },
    seeding_rate_kg_spv_ha: { label: 'cultivarsDetails.seedingRate', unit: 'cultivarsDetails.unitSeeding' },
    target_plants_m2: { label: 'cultivarsDetails.targetPlants', unit: 'cultivarsDetails.unitPlants' },
    sowing_depth_cm: { label: 'cultivarsDetails.sowingDepth', unit: 'cultivarsDetails.unitCm' },
};

export type GroupId = "fit" | "cattle" | "soilCover" | "integration" | "planting";

// The groups after the summary, in the app sheet's order. A group tied to a use is what
// the app shows only for cultivars with that use.
export const GROUPS: { id: GroupId; title: DictKey; use?: CultivarUse; scales?: ScaleKey[]; ranges?: RangeKey[] }[] = [
    {
        id: "fit",
        title: 'cultivarPage.fitCard',
        scales: ["fertility_requirement", "drought_tolerance", "waterlogging_tolerance", "cold_tolerance", "spittlebug_resistance"],
    },
    {
        id: "cattle",
        title: 'cultivarPage.cattleCard',
        use: "pastejo",
        ranges: ["dm_yield_t_ha_year", "crude_protein_pct", "stocking_rate_ua_ha", "daily_gain_g"],
    },
    { id: "soilCover", title: 'cultivarPage.soilCoverCard', use: "cobertura_solo", scales: ["ground_cover_speed", "desiccation_ease"] },
    { id: "integration", title: 'cultivarPage.integrationCard', use: "integracao", scales: ["shade_tolerance", "intercropping_ease"] },
    { id: "planting", title: 'cultivarPage.plantingCard', ranges: ["seeding_rate_kg_spv_ha", "target_plants_m2", "sowing_depth_cm"] },
];

const DETAIL_LABELS: Record<string, DictKey> = {
    uses: 'cultivarsDetails.uses',
    growth_cycle: 'cultivarsDetails.growthCycle',
    propagation: 'cultivarsDetails.propagation',
    source: 'cultivarsDetails.source',
    source_title: 'cultivarsDetails.sourceTitle',
    source_url: 'cultivarsDetails.sourceUrl',
    source_checked_on: 'cultivarsDetails.sourceCheckedOn',
};

// What the API answers a refused details save with, as the message staff read.
export const SAVE_ERRORS: Record<string, DictKey> = {
    range_inverted: 'cultivarsDetails.rangeInvertedError',
    range_negative: 'cultivarsDetails.rangeNegativeError',
    percent_out_of_range: 'cultivarsDetails.percentOutOfRangeError',
    invalid_source_url: 'cultivarsDetails.invalidSourceUrlError',
    source_title_too_long: 'cultivarsDetails.sourceTitleTooLongError',
    invalid_date: 'cultivarsDetails.invalidDateError',
};

// Names a field the way the form labels it, for the Pasto Certo summary.
export function fieldLabel(field: string): DictKey | null {
    if (field in SCALE_LABELS) return SCALE_LABELS[field as ScaleKey];
    if (field in RANGES) return RANGES[field as RangeKey].label;
    if (field in USE_LABELS) return USE_LABELS[field as CultivarUse];
    return DETAIL_LABELS[field] ?? null;
}
