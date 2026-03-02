import type { CreateCultivarRequest, UpdateCultivarRequest, CultivarResponse } from "@/types";
import { fetchWithRefresh } from "@/api/auth";
import { parseResponse, jsonFetch } from "@/api/helpers";
import { API_BASE } from "@/api/config";

// Public
export async function countCultivars(): Promise<number> {
  const res = await jsonFetch(`${API_BASE}/cultivars/count`, "GET");
  const json = await parseResponse<{ count: number }>(res, "Failed to count cultivars");
  return json.count ?? 0;
}

export async function getCultivars(): Promise<CultivarResponse[]> {
  const res = await jsonFetch(`${API_BASE}/cultivars`, "GET");
  return parseResponse<CultivarResponse[]>(res, "Failed to fetch cultivars");
}

export async function getCultivarByID(id: string): Promise<CultivarResponse> {
  const res = await jsonFetch(`${API_BASE}/cultivars/${id}`, "GET");
  return parseResponse<CultivarResponse>(res, "Failed to fetch cultivar by id");
}

// Protected
export async function createCultivar(data: CreateCultivarRequest): Promise<CultivarResponse> {
  return fetchWithRefresh<CultivarResponse>(`${API_BASE}/cultivars`, "POST", data);
}

export async function updateCultivar(id: string, data: UpdateCultivarRequest): Promise<CultivarResponse> {
  return fetchWithRefresh<CultivarResponse>(`${API_BASE}/cultivars/${id}`, "PATCH", data);
}

export async function deleteCultivar(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/cultivars/${id}`, "DELETE");
}
