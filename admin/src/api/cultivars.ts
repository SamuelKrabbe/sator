import type { Cultivar } from "@/types";

const API_BASE = import.meta.env.VITE_API_BASE;


export async function countCultivars(): Promise<number> {
  const res = await fetch(`${API_BASE}/cultivars/count`, { credentials: "include" });
  if (!res.ok) throw new Error("Failed to count cultivars");
  const json = await res.json();
  return json.data?.count ?? 0;
}

export async function getCultivars(): Promise<Cultivar[]> {
  const res = await fetch(`${API_BASE}/cultivars`, { credentials: "include" });
  if (!res.ok) throw new Error("Failed to fetch cultivars");
  const json = await res.json();
  return json.data ?? [];
}

export async function createCultivar(data: {
  name: string;
  pms_podium: string;
  pms_golden: string;
}): Promise<Cultivar> {
  const res = await fetch(`${API_BASE}/cultivars`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to create cultivar");
  const json = await res.json();
  return json.data;
}

export async function updateCultivar(
  id: string,
  data: { name: string; pms_podium: string; pms_golden: string }
): Promise<Cultivar> {
  const res = await fetch(`${API_BASE}/cultivars/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to update cultivar");
  const json = await res.json();
  return json.data;
}

export async function deleteCultivar(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/cultivars/${id}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to delete cultivar");
}
