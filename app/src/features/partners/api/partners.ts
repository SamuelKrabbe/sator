import { parseResponse, jsonFetch, API_BASE } from "@/lib/api";
import type { 
  PartnerResponse, 
  ListPartnersRequest 
} from "@/features/partners";

const ENDPOINT = `${API_BASE}/partners`;

// Protected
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

