import type { CultivarDetails, CultivarDetailsDTO } from "@/types";

const API_BASE = import.meta.env.VITE_API_BASE;

export async function getCultivarDetailsByCultivarID(id: string): Promise<CultivarDetails> {
  const res = await fetch(`${API_BASE}/cultivars/${id}/details`, { credentials: "include" });
  if (!res.ok) throw new Error("Failed to fetch cultivar details");
  const json = await res.json();
  return json.data;
}

export async function createCultivarDetails(
  cultivarId: string,
  data: CultivarDetailsDTO
): Promise<CultivarDetails> {
  const res = await fetch(`${API_BASE}/cultivars/${cultivarId}/details`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to create cultivar details");
  const json = await res.json();
  return json.data;
}

export async function updateCultivarDetails(
  cultivarId: string,
  data: CultivarDetailsDTO
): Promise<CultivarDetails> {
  const res = await fetch(`${API_BASE}/cultivars/${cultivarId}/details`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to update cultivar details");
  const json = await res.json();
  return json.data;
}

export async function deleteCultivarDetails(cultivarId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/cultivars/${cultivarId}/details`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to delete cultivar details");
}
