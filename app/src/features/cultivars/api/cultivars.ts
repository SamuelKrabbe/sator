import type { CultivarResponse, CultivarWithDetailsResponse } from "@/features/cultivars";
import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";

export async function getCultivars(onResponse?: (res: Response) => void): Promise<CultivarResponse[]> {
  return fetchWithRefresh<CultivarResponse[]>(`${API_BASE}/cultivars`, "GET", undefined, onResponse);
}

export async function getCultivarsWithDetails(onResponse?: (res: Response) => void): Promise<CultivarWithDetailsResponse[]> {
  return fetchWithRefresh<CultivarWithDetailsResponse[]>(`${API_BASE}/cultivars/detailed`, "GET", undefined, onResponse);
}

export async function getCultivarByID(id: string): Promise<CultivarResponse> {
  return fetchWithRefresh<CultivarResponse>(`${API_BASE}/cultivars/${id}`, "GET");
}

