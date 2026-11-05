export interface NumericRange {
  lower: string | null;
  upper: string | null;
}

export type GrowthCycleEnum = "perene" | "anual";

export const CULTIVAR_USES = ["pastejo", "cobertura_solo", "integracao", "feno", "silagem"] as const;
export type CultivarUse = (typeof CULTIVAR_USES)[number];
export type Propagation = "seed" | "seedlings";
export type SourceType = "embrapa" | "unipasto" | "other";

/** Ordenado por precedência: a primeira entrada é a que leva o crédito de um número. */
export interface DetailsSource {
  type: SourceType;
  title: string | null;
  url: string | null;
  checked_on: string | null;
}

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

/** Todo campo é opcional: um registro em cache de antes da remodelagem não tem nenhum. */
export type CultivarDetailsResponse = {
  id: string;
  cultivar_id: string;
  uses?: CultivarUse[] | null;
  growth_cycle?: GrowthCycleEnum | null;
  propagation?: Propagation | null;
  sources?: DetailsSource[] | null;
  created_by?: string;
  updated_by?: string;
  created_at?: string;
  updated_at?: string;
} & Partial<Record<ScaleKey, number | null>> & Partial<Record<RangeKey, NumericRange | null>>;

export const emptyRange = (): NumericRange => ({
  lower: null,
  upper: null,
});

/** Ordem canônica; um valor novo de uma API mais recente é descartado, não exibido como chave crua. */
export function knownUses(details: Pick<CultivarDetailsResponse, "uses"> | null | undefined): CultivarUse[] {
  const uses = details?.uses ?? [];
  return CULTIVAR_USES.filter((u) => uses.includes(u));
}
