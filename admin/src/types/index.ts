export interface Cultivar {
  id: string;
  name: string;
  pms_podium: string;
  pms_golden: string;
  created_at: string;
  updated_at: string;
}

export interface CultivarDTO {
  name: string;
  pms_podium: string;
  pms_golden: string;
}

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
