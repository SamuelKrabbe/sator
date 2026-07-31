import type { StandardWithPms } from "@/features/standards";
import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";

// Protected (brand session)
export async function getStandards(): Promise<StandardWithPms[]> {
  return fetchWithRefresh<StandardWithPms[]>(`${API_BASE}/standards`, "GET");
}
