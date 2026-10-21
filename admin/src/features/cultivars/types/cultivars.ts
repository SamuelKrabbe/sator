import { readableUrl } from "@/utils/url";

export interface NumericRange {
  lower: string | null;
  upper: string | null;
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

export const CULTIVAR_USES = ["pastejo", "cobertura_solo", "integracao", "feno", "silagem"] as const;
export type CultivarUse = (typeof CULTIVAR_USES)[number];
export type Propagation = "seed" | "seedlings";
export type DetailsSource = "embrapa" | "unipasto" | "other";

// Pasto Certo's own five steps, Baixa (1) to Alta (5).
export const SCALE_STEPS = [1, 2, 3, 4, 5] as const;

export const SCALE_KEYS = [
  "fertility_requirement",
  "drought_tolerance",
  "waterlogging_tolerance",
  "cold_tolerance",
  "spittlebug_resistance",
  "ground_cover_speed",
  "desiccation_ease",
  "shade_tolerance",
  "intercropping_ease",
] as const;
export type ScaleKey = (typeof SCALE_KEYS)[number];

export const RANGE_KEYS = [
  "dm_yield_t_ha_year",
  "crude_protein_pct",
  "stocking_rate_ua_ha",
  "daily_gain_g",
  "seeding_rate_kg_spv_ha",
  "target_plants_m2",
  "sowing_depth_cm",
] as const;
export type RangeKey = (typeof RANGE_KEYS)[number];

// PATCH replaces the record as sent, so every field travels and null clears it.
export type CultivarDetailsRequest = {
  uses: CultivarUse[];
  growth_cycle: GrowthCycleEnum | null;
  propagation: Propagation | null;
  source: DetailsSource | null;
  source_title: string | null;
  source_url: string | null;
  source_checked_on: string | null;
} & Record<ScaleKey, number | null> & Record<RangeKey, NumericRange | null>;

export type DetailsField = keyof CultivarDetailsRequest;

// Partial: a record cached before 5.30 carries none of these.
export type CultivarDetailsResponse = Partial<CultivarDetailsRequest> & {
  id: string;
  cultivar_id: string;
  created_by?: string;
  updated_by?: string;
  created_at?: string;
  updated_at?: string;
};

export interface CultivarWithDetailsResponse extends CultivarResponse {
  details: CultivarDetailsResponse | null;
}

// The form keeps every range as a pair of inputs; cleanDetailsDTO turns an empty pair into null.
export type DetailsForm = Omit<CultivarDetailsRequest, RangeKey> & Record<RangeKey, NumericRange>;

export const emptyRange = (): NumericRange => ({
  lower: null,
  upper: null,
});

// Local date, not toISOString: after 21:00 in Brazil the UTC date is already tomorrow.
export function todayISO(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// A blank source starts as Embrapa, checked today: Pasto Certo is where staff copy from.
export function detailsToForm(d: CultivarDetailsResponse | null | undefined, today: string = todayISO()): DetailsForm {
  const form = {
    uses: d?.uses ?? [],
    growth_cycle: d?.growth_cycle ?? null,
    propagation: d?.propagation ?? null,
    source: d?.source ?? "embrapa",
    source_title: d?.source_title ?? null,
    source_url: d?.source_url ?? null,
    source_checked_on: d?.source_checked_on ?? today,
  } as DetailsForm;
  for (const key of SCALE_KEYS) form[key] = d?.[key] ?? null;
  for (const key of RANGE_KEYS) form[key] = d?.[key] ?? emptyRange();
  return form;
}

export function cleanDetailsDTO(form: DetailsForm): CultivarDetailsRequest {
  const text = (v: string | null) => (v?.trim() ? v.trim() : null);
  const range = (r: NumericRange): NumericRange | null => {
    const lower = r.lower?.trim() ? r.lower.trim() : null;
    const upper = r.upper?.trim() ? r.upper.trim() : null;
    return lower === null && upper === null ? null : { lower, upper };
  };
  const dto = {
    ...form,
    uses: CULTIVAR_USES.filter((u) => form.uses.includes(u)),
    source_title: text(form.source_title),
    source_url: text(form.source_url),
    source_checked_on: text(form.source_checked_on),
  } as CultivarDetailsRequest;
  for (const key of RANGE_KEYS) dto[key] = range(form[key]);
  return dto;
}

export type DetailsErrorKey =
  | "invalidNumberError"
  | "rangeInvertedError"
  | "rangeNegativeError"
  | "percentOutOfRangeError"
  | "invalidSourceUrlError"
  | "sourceTitleTooLongError";

export const SOURCE_TITLE_MAX = 200;

// What the API's decimal parser reads: no exponent, no hex, no "Infinity", unlike Number().
const API_DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)$/;

// Mirrors the API's checks so the problem shows under its field, not as a failed save.
export function detailsFieldErrors(form: DetailsForm): Partial<Record<DetailsField, DetailsErrorKey>> {
  const errors: Partial<Record<DetailsField, DetailsErrorKey>> = {};
  const num = (v: string | null) => (v?.trim() ? Number(v) : null);
  for (const key of RANGE_KEYS) {
    const unreadable = (v: string | null) => !!v?.trim() && !API_DECIMAL.test(v.trim());
    if (unreadable(form[key].lower) || unreadable(form[key].upper)) {
      errors[key] = "invalidNumberError";
      continue;
    }
    const lower = num(form[key].lower);
    const upper = num(form[key].upper);
    // Daily gain alone may go negative: a dry season can cost weight.
    if (key !== "daily_gain_g" && ((lower ?? 0) < 0 || (upper ?? 0) < 0)) errors[key] = "rangeNegativeError";
    else if (lower !== null && upper !== null && lower > upper) errors[key] = "rangeInvertedError";
    else if (key === "crude_protein_pct" && ((lower ?? 0) > 100 || (upper ?? 0) > 100)) errors[key] = "percentOutOfRangeError";
  }
  const url = form.source_url?.trim();
  if (url && !/^https?:\/\/[^/\s]+/i.test(url)) errors.source_url = "invalidSourceUrlError";
  if ([...(form.source_title?.trim() ?? "")].length > SOURCE_TITLE_MAX) errors.source_title = "sourceTitleTooLongError";
  return errors;
}

export interface PastoCertoUnrecognised {
  field: string;
  label: string;
  value: string;
}

// What the API read from one page: only the values the page had, plus what it lacked.
export interface PastoCertoReadResult {
  common_name: string;
  cultivar: string;
  source_url: string;
  values: Partial<Omit<CultivarDetailsRequest, "uses" | RangeKey>> &
    Partial<Record<RangeKey, { lower: string; upper: string }>> & {
      uses?: Partial<Record<CultivarUse, boolean>>;
    };
  missing: string[];
  unrecognised: PastoCertoUnrecognised[];
}

// Pasto Certo wins every conflict, and the record is then cited to it, so a field the page
// lacks or garbles is cleared rather than left holding a value from elsewhere.
export function applyPastoCertoRead(
  form: DetailsForm,
  read: PastoCertoReadResult,
  today: string = todayISO(),
): { form: DetailsForm; filled: Set<DetailsField> } {
  const next: DetailsForm = { ...form };
  const filled = new Set<DetailsField>();
  const cleared = new Set([...read.missing, ...read.unrecognised.map((u) => u.field)]);
  const v = read.values;

  if (v.propagation) {
    next.propagation = v.propagation;
    filled.add("propagation");
  } else if (cleared.has("propagation")) next.propagation = null;

  for (const key of SCALE_KEYS) {
    const value = v[key];
    if (value != null) {
      next[key] = value;
      filled.add(key);
    } else if (cleared.has(key)) next[key] = null;
  }
  for (const key of RANGE_KEYS) {
    const value = v[key];
    if (value) {
      next[key] = { lower: value.lower || null, upper: value.upper || null };
      filled.add(key);
    } else if (cleared.has(key)) next[key] = emptyRange();
  }

  if (v.uses) {
    const uses = new Set(next.uses);
    for (const [use, on] of Object.entries(v.uses) as [CultivarUse, boolean][]) {
      if (on) uses.add(use);
      else uses.delete(use);
    }
    next.uses = CULTIVAR_USES.filter((u) => uses.has(u));
    filled.add("uses");
  }

  next.source = "embrapa";
  next.source_title = "Pasto Certo";
  next.source_url = readableUrl(read.source_url);
  next.source_checked_on = today;
  for (const key of ["source", "source_title", "source_url", "source_checked_on"] as const) filled.add(key);
  return { form: next, filled };
}
