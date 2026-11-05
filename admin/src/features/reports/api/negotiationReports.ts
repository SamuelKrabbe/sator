import { API_BASE, ApiError } from "@/lib/api";
import { fetchWithRefresh, withRefresh } from "@/features/auth";
import type {
  AnonymizeResponse,
  BreakdownResponse,
  Dimension,
  ListResponse,
  Metric,
  NegotiationDetail,
  ReportQuery,
  SummaryResponse,
} from "../types/report";

const ENDPOINT = `${API_BASE}/reports/negotiations`;

export function reportSearchParams(q: ReportQuery): URLSearchParams {
  const params = new URLSearchParams({
    from: q.from,
    to: q.to,
    compare_from: q.compareFrom,
    compare_to: q.compareTo,
  });
  if (q.filters.brandId) params.set("brand_id", q.filters.brandId);
  if (q.filters.partnerId) params.set("partner_id", q.filters.partnerId);
  if (q.filters.state) params.set("state", q.filters.state);
  if (q.filters.client) params.set("client", q.filters.client);
  return params;
}

export function getNegotiationSummary(q: ReportQuery): Promise<SummaryResponse> {
  return fetchWithRefresh<SummaryResponse>(`${ENDPOINT}/summary?${reportSearchParams(q)}`, "GET");
}

export function getNegotiationBreakdown(
  q: ReportQuery,
  dimension: Dimension,
  sort: Metric,
  page: number,
): Promise<BreakdownResponse> {
  const params = reportSearchParams(q);
  params.set("dimension", dimension);
  params.set("sort", sort);
  params.set("page", String(page));
  return fetchWithRefresh<BreakdownResponse>(`${ENDPOINT}/breakdown?${params}`, "GET");
}

export function getNegotiationList(q: ReportQuery, page: number): Promise<ListResponse> {
  const params = reportSearchParams(q);
  params.set("page", String(page));
  return fetchWithRefresh<ListResponse>(`${ENDPOINT}?${params}`, "GET");
}

export function getNegotiation(id: string): Promise<NegotiationDetail> {
  return fetchWithRefresh<NegotiationDetail>(`${ENDPOINT}/${encodeURIComponent(id)}`, "GET");
}

export function anonymizeNegotiation(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${ENDPOINT}/${encodeURIComponent(id)}/anonymize`, "POST");
}

export function anonymizeNegotiationsOfClient(client: string): Promise<AnonymizeResponse> {
  const params = new URLSearchParams({ client });
  return fetchWithRefresh<AnonymizeResponse>(`${ENDPOINT}/anonymize?${params}`, "POST");
}

export interface CsvExport {
  blob: Blob;
  filename: string;
}

/** Um Blob, não JSON: fetchWithRefresh tentaria ler o CSV como envelope de resposta. */
export async function exportNegotiationsCsv(q: ReportQuery): Promise<CsvExport> {
  const res = await withRefresh(() => fetch(`${ENDPOINT}/export?${reportSearchParams(q)}`, { credentials: "include" }));
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(body?.error ?? "Request failed", res.status, body?.code);
  }
  return { blob: await res.blob(), filename: `negociacoes-${q.from}-${q.to}.csv` };
}
