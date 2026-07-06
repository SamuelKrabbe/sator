import type { CultivarDetailsResponse } from "@/features/cultivars";
import { parseResponse, jsonFetch, API_BASE } from "@/lib/api";

// Public
export async function getCultivarDetailsByCultivarID(id: string): Promise<CultivarDetailsResponse> {
  const res = await jsonFetch(`${API_BASE}/cultivars/${id}/details`, "GET");
  return parseResponse<CultivarDetailsResponse>(res, "Failed to fetch cultivar details by cultivar id");
}

