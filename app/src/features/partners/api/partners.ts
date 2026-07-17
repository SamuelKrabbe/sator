import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";
import type { 
  PartnerResponse, 
  ListPartnersRequest 
} from "@/features/partners";

const ENDPOINT = `${API_BASE}/partners`;

// Protected
export async function getPartners(data: ListPartnersRequest): Promise<PartnerResponse[]> {
  const params = new URLSearchParams();
  if (data.is_active !== undefined) params.set("is_active", String(data.is_active));

  return fetchWithRefresh<PartnerResponse[]>(`${ENDPOINT}?${params.toString()}`, "GET");
}

export async function getPartnerByID(id: string): Promise<PartnerResponse> {
  return fetchWithRefresh<PartnerResponse>(`${ENDPOINT}/${id}`, "GET");
}
