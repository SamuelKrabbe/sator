export interface NumericRange {
  lower: string | null;
  upper: string | null;
}

export type GrowthCycleEnum = "perene" | "anual";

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

export const emptyRange = (): NumericRange => ({
  lower: null,
  upper: null,
});

export const GROWTH_CYCLE_LABELS: Record<string, string> = {
  perene: "Perene",
  anual: "Anual",
};
