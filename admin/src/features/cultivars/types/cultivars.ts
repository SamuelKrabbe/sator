import type { Language } from "@/i18n";

export interface NumericRange {
  lower: string | null;
  upper: string | null;
}

// Staff type one language and the API translates on save. The request stays a
// plain string, so the UI can never bypass detection.
export interface LocalizedText {
  pt: string;
  en: string;
  es: string;
  source_lang: Language;
}

export type GrowthCycleEnum = "perene" | "anual";

export interface CultivarResponse {
  id: string;
  name: string;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  is_brs: boolean;
  species: string | null;
  // Computed server-side; never parse the binomial, since the trade genus diverges
  // from it for Brachiaria and Panicum.
  species_genus: string | null;
  species_label: string | null;
}

export interface CultivarCreateRequest {
  name: string;
  is_brs: boolean;
  species?: string | null;
}

export interface CultivarUpdateRequest {
  name?: string | null;
  is_brs?: boolean | null;
  species?: string | null;
}

// The API owns the supported list — never hardcode it here, same hazard
// CLAUDE.md flags for SSE entity strings.
export type SpeciesOption = {
  value: string;
  genus: string;
  label: string;
};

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

export interface CultivarWithDetailsResponse extends CultivarResponse {
  details: CultivarDetailsResponse | null;
}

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

// A bare string is a legacy row. Otherwise pick the staff member's own words via
// source_lang, so the edit form reopens in the language they typed.
export function sourceLanguageText(value: LocalizedText | string | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === "string") return value;
  return value[value.source_lang] ?? null;
}

// Read in the admin UI's language, falling back to the source for a row still
// mid-backfill. A bare string is a pre-i18n record, always Portuguese.
export function viewerLanguageText(
  value: LocalizedText | string | null | undefined,
  language: Language,
): string | null {
  if (!value) return null;
  if (typeof value === "string") return value;
  return value[language] || value[value.source_lang] || null;
}

export function detailsToForm(d: CultivarDetailsResponse | null | undefined): CultivarDetailsRequest {
  if (!d) return emptyDetailsForm();
  return {
    growth_form: sourceLanguageText(d.growth_form),
    height_cm: d.height_cm ?? emptyRange(),
    usage: sourceLanguageText(d.usage),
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

// Text is sent only when it differs from what was loaded: the API re-translates
// whatever it receives, so an unchanged resend costs DeepL calls and fails on an outage.
export function cleanDetailsDTO(
  form: CultivarDetailsRequest,
  loaded: CultivarDetailsRequest = emptyDetailsForm(),
): CultivarDetailsRequest {
  const cleanRange = (r: NumericRange | null | undefined): NumericRange | null => {
    if (!r) return null;
    const lower = r.lower?.trim() ? r.lower : null;
    const upper = r.upper?.trim() ? r.upper : null;
    return lower === null && upper === null ? null : { lower, upper };
  };

  const { growth_form, usage, ...rest } = form;
  const changed = (now: string | null | undefined, before: string | null | undefined) =>
    (now ?? "") !== (before ?? "");

  return {
    ...rest,
    ...(changed(growth_form, loaded.growth_form) ? { growth_form: growth_form ?? "" } : {}),
    ...(changed(usage, loaded.usage) ? { usage: usage ?? "" } : {}),
    height_cm: cleanRange(form.height_cm),
    dry_matter_protein_percent: cleanRange(form.dry_matter_protein_percent),
    sowing_depth_cm: cleanRange(form.sowing_depth_cm),
    forage_production_ton_ms_ha_year: cleanRange(form.forage_production_ton_ms_ha_year),
  };
}

export type DetailsFormErrorKey = "rangeInvertedError" | "integerRequiredError";

// Mirrors the API's range_inverted / integer_required checks so the staff member sees
// the problem before the save, not as a failed request.
export function detailsFormError(form: CultivarDetailsRequest): DetailsFormErrorKey | null {
  const ranges = [
    form.height_cm,
    form.dry_matter_protein_percent,
    form.sowing_depth_cm,
    form.forage_production_ton_ms_ha_year,
  ];
  for (const r of ranges) {
    if (r?.lower?.trim() && r.upper?.trim() && Number(r.lower) > Number(r.upper)) return "rangeInvertedError";
  }

  const counts = [
    form.rainfall_min_mm,
    form.ind_soil_fertility,
    form.ind_digestibility,
    form.ind_palatability,
    form.ind_drought_tolerance,
    form.ind_cold_tolerance,
    form.ind_spittlebug_tolerance,
  ];
  if (counts.some((n) => n != null && !Number.isInteger(n))) return "integerRequiredError";

  return null;
}
