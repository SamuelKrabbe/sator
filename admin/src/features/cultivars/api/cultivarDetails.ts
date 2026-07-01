import type { CultivarDetailsResponse, CultivarDetailsRequest } from "@/features/cultivars/types";
import { fetchWithRefresh } from "@/features/auth/api";
import { parseResponse, jsonFetch, API_BASE } from "@/lib/api";

// Public
export async function getCultivarDetailsByCultivarID(id: string): Promise<CultivarDetailsResponse> {
  const res = await jsonFetch(`${API_BASE}/cultivars/${id}/details`, "GET");
  return parseResponse<CultivarDetailsResponse>(res, "Failed to fetch cultivar details by cultivar id");
}

// Protected
export async function createCultivarDetails(cultivarId: string, data: CultivarDetailsRequest): Promise<CultivarDetailsResponse> {
  return fetchWithRefresh<CultivarDetailsResponse>(`${API_BASE}/cultivars/${cultivarId}/details`, "POST", data);
}

export async function updateCultivarDetails(cultivarId: string, data: CultivarDetailsRequest): Promise<CultivarDetailsResponse> {
  return fetchWithRefresh<CultivarDetailsResponse>(`${API_BASE}/cultivars/${cultivarId}/details`, "PATCH", data);
}

export async function deleteCultivarDetails(cultivarId: string): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/cultivars/${cultivarId}/details`, "DELETE");
}
