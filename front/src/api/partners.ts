import type { PartnerResponse, ListPartnersRequest } from "@/types";
import { parseResponse, jsonFetch } from "@/api/helpers";
import { API_BASE } from "@/api/config";

// Public
export async function countPartners(): Promise<number> {
  const res = await jsonFetch(`${API_BASE}/partners/count`, "GET");
  const json = await parseResponse<{ count: number }>(res, "Failed to count partners");
  return json.count ?? 0;
}

export async function getPartners(data: ListPartnersRequest): Promise<PartnerResponse[]> {
  const params = new URLSearchParams();
  if (data.is_active !== undefined) params.set("is_active", String(data.is_active));

  const res = await jsonFetch(`${API_BASE}/partners?${params.toString()}`, "GET");
  return parseResponse<PartnerResponse[]>(res, "Failed to fetch partners");
}

export async function getPartnerByID(id: string): Promise<PartnerResponse> {
  const res = await jsonFetch(`${API_BASE}/partners/${id}`, "GET");
  return parseResponse<PartnerResponse>(res, "Failed to fetch partner by id");
}

