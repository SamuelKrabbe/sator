import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";
import type { FooterEntry } from "../types";

export async function getFooterEntries(): Promise<FooterEntry[]> {
  return fetchWithRefresh<FooterEntry[]>(`${API_BASE}/footer-entries`, "GET");
}
