import type { CultivarDetailsResponse } from "@/types";
import { API_BASE } from "@/api/config";
import { parseResponse, jsonFetch } from "@/api/helpers";

// Public
export async function getCultivarDetailsByCultivarID(id: string): Promise<CultivarDetailsResponse> {
  const res = await jsonFetch(`${API_BASE}/cultivars/${id}/details`, "GET");
  return parseResponse<CultivarDetailsResponse>(res, "Failed to fetch cultivar details by cultivar id");
}

