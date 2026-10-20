import type { StandardWithPms } from "@/features/standards";
import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";

export async function getStandards(onResponse?: (res: Response) => void): Promise<StandardWithPms[]> {
  return fetchWithRefresh<StandardWithPms[]>(`${API_BASE}/standards`, "GET", undefined, onResponse);
}
