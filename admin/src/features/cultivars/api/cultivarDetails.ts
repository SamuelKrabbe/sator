import type { CultivarDetailsResponse, CultivarDetailsRequest } from "@/features/cultivars/types";
import { fetchWithRefresh } from "@/features/auth/api";
import { parseResponse, jsonFetch, API_BASE } from "@/lib/api";

const ENDPOINT = `${API_BASE}/cultivars`;

// Public
export async function getCultivarDetailsByCultivarID(cultivarId: string): Promise<CultivarDetailsResponse> {
  const res = await jsonFetch(`${ENDPOINT}/${cultivarId}/details`, "GET");
  return parseResponse<CultivarDetailsResponse>(res, "Failed to fetch cultivar details by cultivar id");
}

// Protected
export async function createCultivarDetails(cultivarId: string, data: CultivarDetailsRequest): Promise<CultivarDetailsResponse> {
  return fetchWithRefresh<CultivarDetailsResponse>(`${ENDPOINT}/${cultivarId}/details`, "POST", data);
}

export async function updateCultivarDetails(cultivarId: string, data: CultivarDetailsRequest): Promise<CultivarDetailsResponse> {
  return fetchWithRefresh<CultivarDetailsResponse>(`${ENDPOINT}/${cultivarId}/details`, "PATCH", data);
}

export async function deleteCultivarDetails(cultivarId: string): Promise<void> {
  return fetchWithRefresh<void>(`${ENDPOINT}/${cultivarId}/details`, "DELETE");
}
