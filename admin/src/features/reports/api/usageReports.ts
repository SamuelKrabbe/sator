import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";
import type { ReportQuery } from "../types/report";
import type {
  InactiveResponse,
  UsageBreakdownResponse,
  UsageDimension,
  UsageSummaryResponse,
} from "../types/usage";

const ENDPOINT = `${API_BASE}/reports/usage`;

// Os endpoints de uso descartam o filtro de cliente, então ele nunca é enviado.
function usageSearchParams(q: ReportQuery): URLSearchParams {
  const params = new URLSearchParams({
    from: q.from,
    to: q.to,
    compare_from: q.compareFrom,
    compare_to: q.compareTo,
  });
  if (q.filters.brandId) params.set("brand_id", q.filters.brandId);
  if (q.filters.partnerId) params.set("partner_id", q.filters.partnerId);
  if (q.filters.state) params.set("state", q.filters.state);
  return params;
}

export function getUsageSummary(q: ReportQuery): Promise<UsageSummaryResponse> {
  return fetchWithRefresh<UsageSummaryResponse>(`${ENDPOINT}/summary?${usageSearchParams(q)}`, "GET");
}

export function getUsageBreakdown(q: ReportQuery, dimension: UsageDimension, page: number): Promise<UsageBreakdownResponse> {
  const params = usageSearchParams(q);
  params.set("dimension", dimension);
  params.set("page", String(page));
  return fetchWithRefresh<UsageBreakdownResponse>(`${ENDPOINT}/breakdown?${params}`, "GET");
}

export function getInactiveCodes(q: ReportQuery): Promise<InactiveResponse> {
  return fetchWithRefresh<InactiveResponse>(`${ENDPOINT}/inactive?${usageSearchParams(q)}`, "GET");
}
