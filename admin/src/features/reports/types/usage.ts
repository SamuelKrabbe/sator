import type { Granularity } from "./report";

export type UsageDimension = "city" | "state" | "brand" | "partner" | "code" | "device_type" | "os";

/** As séries que o gráfico desenha; PDFs e resumos enviados não têm. */
export type UsageMetric = "active_codes" | "active_devices" | "days_of_use";

export interface UsageTotals {
  active_codes: number;
  /** Null quando o período passa da janela bruta: dispositivos só são contados nela. */
  active_devices: number | null;
  days_of_use: number;
  pdfs_sent: number;
  summaries_sent: number;
}

export interface UsageBucket {
  date: string;
  active_codes: number;
  active_devices: number | null;
  days_of_use: number;
}

export interface UsageSummaryResponse {
  totals: UsageTotals;
  compare_totals: UsageTotals;
  series: UsageBucket[];
  /** Vazio quando um período diário é comparado com meses que só existem como rollups. */
  compare_series: UsageBucket[];
  granularity: Granularity;
  /** O começo do período foi lido em meses inteiros, então um início no meio do mês sai superestimado. */
  rollup: boolean;
  compare_rollup: boolean;
}

export interface UsageCompareValues {
  active_codes: number;
  devices: number | null;
  days_of_use: number;
}

export interface UsageBreakdownRow {
  key: string;
  label: string;
  state: string;
  active_codes: number;
  devices: number | null;
  days_of_use: number;
  last_seen: string;
  /** Null para device_type e os quando a comparação passa da janela bruta. */
  compare: UsageCompareValues | null;
}

export interface UsageBreakdownResponse {
  rows: UsageBreakdownRow[];
  total_rows: number;
}

export interface InactiveCode {
  id: string;
  partner_name: string;
  brand_name: string;
  code: string;
  last_seen: string | null;
}

export interface InactiveResponse {
  rows: InactiveCode[];
}
