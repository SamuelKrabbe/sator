import type { CreatePartnerRequest, UpdatePartnerRequest, PartnerResponse, ListPartnersRequest } from "@/types";
import { fetchWithRefresh } from "@/api/auth";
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

// Protected
export async function createPartner(data: CreatePartnerRequest): Promise<PartnerResponse> {
  return fetchWithRefresh<PartnerResponse>(`${API_BASE}/partners`, "POST", data);
}

export async function updatePartner(id: string, data: UpdatePartnerRequest): Promise<PartnerResponse> {
  return fetchWithRefresh<PartnerResponse>(`${API_BASE}/partners/${id}`, "PATCH", data);
}

export async function deletePartner(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/partners/${id}`, "DELETE");
}
