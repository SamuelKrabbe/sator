import type { CultivarResponse } from "@/features/cultivars";
import { parseResponse, jsonFetch, API_BASE } from "@/lib/api";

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

