import type { CreatePartnerRequest, UpdatePartnerRequest, PartnerResponse, ListPartnersRequest } from "@/features/partners/types";
import { fetchWithRefresh } from "@/features/auth/api";
import { parseResponse, jsonFetch, API_BASE } from "@/lib/api";

// Public
export async function countPartnerBrands(): Promise<number> {
  const res = await jsonFetch(`${API_BASE}/partnerBrands/count`, "GET");
  const json = await parseResponse<{ count: number }>(res, "Failed to count partner brands");
  return json.count ?? 0;
}

export async function getPartnerBrands(data: ListPartnersRequest): Promise<PartnerResponse[]> {
  const params = new URLSearchParams();
  if (data.is_active !== undefined) params.set("is_active", String(data.is_active));

  const res = await jsonFetch(`${API_BASE}/partnerBrands?${params.toString()}`, "GET");
  return parseResponse<PartnerResponse[]>(res, "Failed to fetch partner brands");
}

export async function getPartnerBrandByID(id: string): Promise<PartnerResponse> {
  const res = await jsonFetch(`${API_BASE}/partnerBrands/${id}`, "GET");
  return parseResponse<PartnerResponse>(res, "Failed to fetch partner brand by id");
}

// Protected
export async function createPartnerBrand(data: CreatePartnerRequest): Promise<PartnerResponse> {
  return fetchWithRefresh<PartnerResponse>(`${API_BASE}/partnerBrands`, "POST", data);
}

export async function updatePartnerBrand(id: string, data: UpdatePartnerRequest): Promise<PartnerResponse> {
  return fetchWithRefresh<PartnerResponse>(`${API_BASE}/partnerBrands/${id}`, "PATCH", data);
}

export async function deletePartnerBrand(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/partnerBrands/${id}`, "DELETE");
}
