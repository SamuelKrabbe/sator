import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";
import type { PartnerResponse } from "@/features/partners";

const ENDPOINT = `${API_BASE}/partners`;

export async function getPartnerByID(id: string): Promise<PartnerResponse> {
  return fetchWithRefresh<PartnerResponse>(`${ENDPOINT}/${id}`, "GET");
}
