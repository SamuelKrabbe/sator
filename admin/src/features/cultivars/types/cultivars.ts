// ==========================================
// SHARED & ENUM TYPES
// ==========================================

export interface NumericRange {
  lower: string | null;
  upper: string | null;
}

export type GrowthCycleEnum = "perene" | "anual";

export const GROWTH_CYCLE_LABELS: Record<GrowthCycleEnum, string> = {
  perene: "Perene",
  anual: "Anual",
};

// ==========================================
// API RESPONSES & REQUESTS
// ==========================================

export interface CultivarResponse {
  id: string;
  name: string;
  pms_golden: string;
  pms_podium: string;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  is_brs: boolean;
}

export interface CultivarCreateRequest {
  name: string;
  pms_golden: string;
  pms_podium: string;
  is_brs: boolean;
}

export interface CultivarUpdateRequest {
  name?: string | null;
  pms_golden?: string | null;
  pms_podium?: string | null;
  is_brs?: boolean | null;
}

export interface CultivarDetailsRequest {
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

export interface CultivarDetailsResponse {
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
  created_by?: string;
  updated_by?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CultivarWithDetailsResponse extends CultivarResponse {
  details: CultivarDetailsResponse | null;
}

// ==========================================
// FORM UTILITIES & HELPERS
// ==========================================

export const emptyRange = (): NumericRange => ({
  lower: null,
  upper: null,
});

export const emptyDetailsForm = (): CultivarDetailsRequest => ({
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

export function detailsToForm(d: CultivarDetailsResponse | null | undefined): CultivarDetailsRequest {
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

export function cleanDetailsDTO(form: CultivarDetailsRequest): CultivarDetailsRequest {
  // Handles null, undefined, AND empty form strings ("") cleanly
  const cleanRange = (r: NumericRange | null | undefined): NumericRange | null => {
    if (!r) return null;
    const lower = r.lower?.trim() ? r.lower : null;
    const upper = r.upper?.trim() ? r.upper : null;
    return lower === null && upper === null ? null : { lower, upper };
  };

  return {
    ...form,
    height_cm: cleanRange(form.height_cm),
    dry_matter_protein_percent: cleanRange(form.dry_matter_protein_percent),
    sowing_depth_cm: cleanRange(form.sowing_depth_cm),
    forage_production_ton_ms_ha_year: cleanRange(form.forage_production_ton_ms_ha_year),
  };
}
