import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";
import type { ImageURLResponse } from "@/features/images";

const ENDPOINT = `${API_BASE}/images`;

export async function getImageURL(id: string): Promise<ImageURLResponse> {
  return fetchWithRefresh<ImageURLResponse>(`${ENDPOINT}/${id}/url`, "GET");
}

export async function getImageURLs(ids: string[]): Promise<Record<string, ImageURLResponse>> {
  return fetchWithRefresh<Record<string, ImageURLResponse>>(`${ENDPOINT}/batch-urls`, "POST", { ids });
}
