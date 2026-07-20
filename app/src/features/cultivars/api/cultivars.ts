import type { CultivarResponse, CultivarWithDetailsResponse } from "@/features/cultivars";
import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";

// Protected
export async function getCultivars(): Promise<CultivarResponse[]> {
  return fetchWithRefresh<CultivarResponse[]>(`${API_BASE}/cultivars`, "GET");
}

export async function getCultivarsWithDetails(): Promise<CultivarWithDetailsResponse[]> {
  return fetchWithRefresh<CultivarWithDetailsResponse[]>(`${API_BASE}/cultivars/detailed`, "GET");
}

export async function getCultivarByID(id: string): Promise<CultivarResponse> {
  return fetchWithRefresh<CultivarResponse>(`${API_BASE}/cultivars/${id}`, "GET");
}

