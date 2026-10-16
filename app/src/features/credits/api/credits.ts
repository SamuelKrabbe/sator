import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";
import type { Credit } from "../types";

export async function getCredits(): Promise<Credit[]> {
  return fetchWithRefresh<Credit[]>(`${API_BASE}/credits`, "GET");
}
