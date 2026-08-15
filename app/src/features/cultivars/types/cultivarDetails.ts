import type { Language } from "@/i18n";

export interface NumericRange {
  lower: string | null;
  upper: string | null;
}

export type GrowthCycleEnum = "perene" | "anual";

export interface LocalizedText {
  pt: string;
  en: string;
  es: string;
  source_lang: Language;
}

export interface CultivarDetailsResponse {
  id: string;
  cultivar_id: string;
  growth_form?: LocalizedText | string | null;
  height_cm?: NumericRange | null;
  usage?: LocalizedText | string | null;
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

// A row can be mid-backfill, with the viewer's locale not yet filled in;
// showing the original language beats showing an empty field. A bare string
// is a record cached in IndexedDB before this feature existed — always
// Portuguese, per the convention those rows were written under.
export function localizedText(
  value: LocalizedText | string | null | undefined,
  language: Language,
): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  return value[language] || value[value.source_lang] || "";
}
