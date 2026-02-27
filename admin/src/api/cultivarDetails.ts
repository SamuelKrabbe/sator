import type { CultivarDetails, CultivarDetailsDTO } from "@/types";
import { parseResponse, jsonFetch } from "@/api/helpers";

const API_BASE = import.meta.env.VITE_API_BASE;

export async function getCultivarDetailsByCultivarID(id: string): Promise<CultivarDetails> {
  const res = await jsonFetch(`${API_BASE}/cultivars/${id}/details`, "GET");
  return parseResponse<CultivarDetails>(res, "Failed to fetch cultivar details");
}

export async function createCultivarDetails(cultivarId: string, data: CultivarDetailsDTO): Promise<CultivarDetails> {
  const res = await jsonFetch(`${API_BASE}/cultivars/${cultivarId}/details`, "POST", data);
  return parseResponse<CultivarDetails>(res, "Failed to create cultivar details");
}

export async function updateCultivarDetails(cultivarId: string, data: CultivarDetailsDTO): Promise<CultivarDetails> {
  const res = await jsonFetch(`${API_BASE}/cultivars/${cultivarId}/details`, "PATCH", data);
  return parseResponse<CultivarDetails>(res, "Failed to update cultivar details");
}

export async function deleteCultivarDetails(cultivarId: string): Promise<void> {
  const res = await jsonFetch(`${API_BASE}/cultivars/${cultivarId}/details`, "DELETE");
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? "Failed to delete cultivar details");
  }
}
