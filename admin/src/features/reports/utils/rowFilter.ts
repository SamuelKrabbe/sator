import type { ReportFilters } from "../types/report";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O filtro que uma linha de detalhamento representa, ou null quando a API não filtraria por ele. */
export function filterForRow(dimension: string, key: string): { filter: keyof ReportFilters; value: string } | null {
  // Marca ou parceiro excluído chega indexado pelo nome, e a API responde 400 a id que não é UUID.
  if (dimension === "brand") return UUID.test(key) ? { filter: "brandId", value: key } : null;
  if (dimension === "partner") return UUID.test(key) ? { filter: "partnerId", value: key } : null;
  if (dimension === "state") return key ? { filter: "state", value: key } : null;
  if (dimension === "client") return key ? { filter: "client", value: key } : null;
  return null;
}
