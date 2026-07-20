import type { CultivarDetailsResponse } from "@/features/cultivars";
import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";

// Protected

export async function getCultivarDetailsByCultivarID(id: string): Promise<CultivarDetailsResponse> {
  return fetchWithRefresh<CultivarDetailsResponse>(`${API_BASE}/cultivars/${id}/details`, "GET");
}

