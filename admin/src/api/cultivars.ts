import type { CultivarRequest, CultivarResponse } from "@/types";
import { parseResponse, jsonFetch } from "@/api/helpers";

const API_BASE = import.meta.env.VITE_API_BASE;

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
  return parseResponse<CultivarResponse>(res, "Failed to fetch cultivar");
}

export async function createCultivar(data: CultivarRequest): Promise<CultivarResponse> {
  const res = await jsonFetch(`${API_BASE}/cultivars`, "POST", data);
  return parseResponse<CultivarResponse>(res, "Failed to create cultivar");
}

export async function updateCultivar(id: string, data: CultivarRequest): Promise<CultivarResponse> {
  const res = await jsonFetch(`${API_BASE}/cultivars/${id}`, "PATCH", data);
  return parseResponse<CultivarResponse>(res, "Failed to update cultivar");
}

export async function deleteCultivar(id: string): Promise<void> {
  const res = await jsonFetch(`${API_BASE}/cultivars/${id}`, "DELETE");
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? "Failed to delete cultivar");
  }
}
