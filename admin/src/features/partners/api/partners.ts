import type { 
  CreatePartnerRequest, 
  UpdatePartnerRequest, 
  PartnerResponse, 
  ListPartnersRequest 
} from "@/features/partners/types";
import { fetchWithRefresh } from "@/features/auth/api";
import { parseResponse, jsonFetch, API_BASE } from "@/lib/api";

const ENDPOINT = `${API_BASE}/partners`;

// Public
export async function countPartners(): Promise<number> {
  const res = await jsonFetch(`${ENDPOINT}/count`, "GET");
  const json = await parseResponse<{ count: number }>(res, "Failed to count partners");
  return json.count ?? 0;
}

export async function getPartners(data: ListPartnersRequest): Promise<PartnerResponse[]> {
  const params = new URLSearchParams();
  if (data.is_active !== undefined) params.set("is_active", String(data.is_active));

  const res = await jsonFetch(`${ENDPOINT}?${params.toString()}`, "GET");
  return parseResponse<PartnerResponse[]>(res, "Failed to fetch partners");
}

export async function getPartnerByID(id: string): Promise<PartnerResponse> {
  const res = await jsonFetch(`${ENDPOINT}/${id}`, "GET");
  return parseResponse<PartnerResponse>(res, "Failed to fetch partner by id");
}

// Protected
export async function createPartner(data: CreatePartnerRequest): Promise<PartnerResponse> {
  return fetchWithRefresh<PartnerResponse>(`${ENDPOINT}`, "POST", data);
}

export async function updatePartner(id: string, data: UpdatePartnerRequest): Promise<PartnerResponse> {
  return fetchWithRefresh<PartnerResponse>(`${ENDPOINT}/${id}`, "PATCH", data);
}

export async function deletePartner(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${ENDPOINT}/${id}`, "DELETE");
}
