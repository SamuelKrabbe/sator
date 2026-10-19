import type { Dimension, ReportFilters } from "../types/report";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The filter a breakdown row stands for, or null when the API could not filter by it. */
export function filterForRow(dimension: Dimension, key: string): { filter: keyof ReportFilters; value: string } | null {
  // A deleted brand or partner arrives keyed by its name, and the API answers 400 to a non-UUID id.
  if (dimension === "brand") return UUID.test(key) ? { filter: "brandId", value: key } : null;
  if (dimension === "partner") return UUID.test(key) ? { filter: "partnerId", value: key } : null;
  if (dimension === "state") return key ? { filter: "state", value: key } : null;
  if (dimension === "client") return key ? { filter: "client", value: key } : null;
  return null;
}
