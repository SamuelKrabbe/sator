import type { CultivarDetails, CultivarDetailsDTO } from "@/types";
import { fetchWithRefresh } from "@/api/auth";
import { API_BASE } from "@/api/config";
import { parseResponse, jsonFetch } from "@/api/helpers";

// Public
export async function getCultivarDetailsByCultivarID(id: string): Promise<CultivarDetails> {
  const res = await jsonFetch(`${API_BASE}/cultivars/${id}/details`, "GET");
  return parseResponse<CultivarDetails>(res, "Failed to fetch cultivar details by cultivar id");
}

// Protected
export async function createCultivarDetails(cultivarId: string, data: CultivarDetailsDTO): Promise<CultivarDetails> {
  return fetchWithRefresh<CultivarDetails>(`${API_BASE}/cultivars/${cultivarId}/details`, "POST", data);
}

export async function updateCultivarDetails(cultivarId: string, data: CultivarDetailsDTO): Promise<CultivarDetails> {
  return fetchWithRefresh<CultivarDetails>(`${API_BASE}/cultivars/${cultivarId}/details`, "PATCH", data);
}

export async function deleteCultivarDetails(cultivarId: string): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/cultivars/${cultivarId}/details`, "DELETE");
}
