import type { UsageDimension, UsageMetric } from "../types/usage";

export const USAGE_DIMENSIONS: readonly UsageDimension[] = ["city", "state", "brand", "partner", "code", "device_type", "os"];
export const DEFAULT_USAGE_DIMENSION: UsageDimension = "code";

export function isRawOnlyDimension(dimension: UsageDimension): boolean {
  return dimension === "device_type" || dimension === "os";
}

export function parseUsageDimension(raw: string | null): UsageDimension {
  return USAGE_DIMENSIONS.find((d) => d === raw) ?? DEFAULT_USAGE_DIMENSION;
}

// A página de negociações lê a mesma URL, então copiar estas chaves cai no mesmo período.
const LINKED_KEYS = ["range", "from", "to", "compare", "brand", "partner", "state"] as const;

/** O relatório de negociações para o período e os filtros que esta página mostra. */
export function negotiationsLink(search: URLSearchParams): string {
  const next = new URLSearchParams();
  for (const key of LINKED_KEYS) {
    const value = search.get(key);
    if (!value) continue;
    // Um preset ignora from/to; um par velho deixado na URL não pode vazar para o link.
    if ((key === "from" || key === "to") && search.get("range") !== "custom") continue;
    next.set(key, value);
  }
  const qs = next.toString();
  return qs ? `/reports/negotiations?${qs}` : "/reports/negotiations";
}

export const USAGE_METRICS: readonly UsageMetric[] = ["days_of_use", "active_codes", "active_devices"];
export const DEFAULT_USAGE_METRIC: UsageMetric = "days_of_use";

export function parseUsageMetric(raw: string | null): UsageMetric {
  return USAGE_METRICS.find((m) => m === raw) ?? DEFAULT_USAGE_METRIC;
}
