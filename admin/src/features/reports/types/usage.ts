import type { Granularity } from "./report";

export type UsageDimension = "city" | "state" | "brand" | "partner" | "code" | "device_type" | "os";

/** The series the chart can draw; PDFs and summaries sent have none. */
export type UsageMetric = "active_codes" | "active_devices" | "days_of_use";

export interface UsageTotals {
  active_codes: number;
  /** Null when the range reaches past the raw window: devices are counted only there. */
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
  /** Empty when a daily range is compared against months that exist only as rollups. */
  compare_series: UsageBucket[];
  granularity: Granularity;
  /** The range's early part was read in whole months, so a mid-month start is overstated. */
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
  /** Null for device_type and os when the comparison reaches past the raw window. */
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
