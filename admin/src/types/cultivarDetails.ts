export interface NumericRange {
  lower: string | null;
  upper: string | null;
  lower_type: "inclusive" | "exclusive";
  upper_type: "inclusive" | "exclusive";
}

export type GrowthCycleEnum = "perene" | "anual";

export interface CultivarDetails {
  id: string;
  cultivar_id: string;
  growth_form?: string | null;
  height_cm?: NumericRange | null;
  usage?: string | null;
  rainfall_min_mm?: number | null;
  dry_matter_protein_percent?: NumericRange | null;
  sowing_depth_cm?: NumericRange | null;
  growth_cycle?: GrowthCycleEnum | null;
  forage_production_ton_ms_ha_year?: NumericRange | null;
  ind_soil_fertility?: number | null;
  ind_digestibility?: number | null;
  ind_palatability?: number | null;
  ind_drought_tolerance?: number | null;
  ind_cold_tolerance?: number | null;
  ind_spittlebug_tolerance?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface CultivarDetailsDTO {
  growth_form?: string | null;
  height_cm?: NumericRange | null;
  usage?: string | null;
  rainfall_min_mm?: number | null;
  dry_matter_protein_percent?: NumericRange | null;
  sowing_depth_cm?: NumericRange | null;
  growth_cycle?: GrowthCycleEnum | null;
  forage_production_ton_ms_ha_year?: NumericRange | null;
  ind_soil_fertility?: number | null;
  ind_digestibility?: number | null;
  ind_palatability?: number | null;
  ind_drought_tolerance?: number | null;
  ind_cold_tolerance?: number | null;
  ind_spittlebug_tolerance?: number | null;
}

export const emptyRange = (): NumericRange => ({
  lower: null,
  upper: null,
  lower_type: "inclusive",
  upper_type: "inclusive",
});

export const emptyDetailsForm = (): CultivarDetailsDTO => ({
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

export function detailsToForm(d: CultivarDetails | null | undefined): CultivarDetailsDTO {
  if (!d) return emptyDetailsForm();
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

export function cleanDetailsDTO(form: CultivarDetailsDTO): CultivarDetailsDTO {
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

export const GROWTH_CYCLE_LABELS: Record<string, string> = {
  perene: "Perene",
  anual: "Anual",
};
