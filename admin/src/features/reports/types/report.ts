export type Granularity = "day" | "month";

export type Metric = "count" | "volume_kg" | "value_brl" | "value_usd";

export type Dimension = "brand" | "partner" | "code" | "city" | "state" | "cultivar" | "client";

export type RangePreset = "thisMonth" | "lastMonth" | "thisYear" | "last12Months" | "custom";

export type CompareMode = "previous" | "yearAgo";

export interface Totals {
  count: number;
  volume_kg: number;
  value_brl: number;
  value_usd: number;
  no_area: number;
  /** Null para quem não é superuser: conta nomes de clientes. */
  clients: number | null;
}

export interface Bucket {
  date: string;
  count: number;
  volume_kg: number;
  value_brl: number;
  value_usd: number;
  no_area: number;
}

export interface SummaryResponse {
  totals: Totals;
  compare_totals: Totals;
  series: Bucket[];
  compare_series: Bucket[];
  granularity: Granularity;
}

export interface CompareValues {
  count: number;
  volume_kg: number;
  value_brl: number;
  value_usd: number;
}

export interface BreakdownRow {
  key: string;
  label: string;
  state: string;
  count: number;
  volume_kg: number;
  value_brl: number;
  value_usd: number;
  no_area: number;
  last_at: string;
  compare: CompareValues;
}

export interface BreakdownResponse {
  rows: BreakdownRow[];
  total_rows: number;
}

export type NegotiationFormat = "pdf" | "summary";

export type NegotiationDelivery = "shared" | "downloaded" | "copied";

export interface ListRow {
  id: string;
  delivered_at: string;
  client_name: string;
  farm_name: string;
  kind: "calculation" | "comparison";
  format: NegotiationFormat;
  delivery: NegotiationDelivery;
  cultivar_names: string[];
  partner_name: string;
  brand_name: string;
  code: string;
  city: string;
  state: string;
  volume_kg: number;
  value: number;
  currency: "BRL" | "USD";
  /** Envios deste orçamento; `delivered_at` é o primeiro. */
  sends: number;
  last_delivered_at: string;
}

export interface ListResponse {
  rows: ListRow[];
  total_rows: number;
}

export interface DetailItem {
  position: number;
  cultivar_name: string;
  standard_ref: string;
  standard_name: string;
  plantation_method: string;
  quantity_mode: string;
  area_ha: number | null;
  volume_kg: number;
  value: number;
  calculation: unknown;
}

export interface NegotiationSend {
  id: string;
  format: NegotiationFormat;
  delivery: NegotiationDelivery;
  delivered_at: string;
}

export interface NegotiationDetail {
  id: string;
  partner_brand_id: string | null;
  partner_id: string | null;
  brand_id: string | null;
  code: string;
  partner_name: string;
  brand_name: string;
  kind: "calculation" | "comparison";
  format: NegotiationFormat;
  delivery: NegotiationDelivery;
  currency: "BRL" | "USD";
  client_name: string;
  farm_name: string;
  city: string;
  state: string;
  country: string;
  delivered_at: string;
  received_at: string;
  anonymized_at: string | null;
  sends: number;
  /** Em ordem crescente de data. */
  deliveries: NegotiationSend[];
  items: DetailItem[];
}

export interface AnonymizeResponse {
  count: number;
}

export interface ReportFilters {
  brandId: string;
  partnerId: string;
  state: string;
  client: string;
}

export interface DateRange {
  from: string;
  to: string;
  compareFrom: string;
  compareTo: string;
}

export interface ReportQuery extends DateRange {
  filters: ReportFilters;
}
