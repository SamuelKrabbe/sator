import { API_BASE } from "@/lib/api";
import type {
  StandardResponse,
  StandardCreateRequest,
  StandardUpdateRequest,
  PmsValueResponse,
  StandardWithBrand,
} from "@/features/standards";
import { fetchWithRefresh } from "@/features/auth";

export async function getStandards(brandId: string): Promise<StandardResponse[]> {
  return fetchWithRefresh<StandardResponse[]>(`${API_BASE}/partner-brands/${brandId}/standards`, "GET");
}

export async function getAllStandards(): Promise<StandardWithBrand[]> {
  return fetchWithRefresh<StandardWithBrand[]>(`${API_BASE}/partner-brands/standards`, "GET");
}

export async function createStandard(brandId: string, data: StandardCreateRequest): Promise<StandardResponse> {
  return fetchWithRefresh<StandardResponse>(`${API_BASE}/partner-brands/${brandId}/standards`, "POST", data);
}

export async function updateStandard(id: string, data: StandardUpdateRequest): Promise<StandardResponse> {
  return fetchWithRefresh<StandardResponse>(`${API_BASE}/standards/${id}`, "PATCH", data);
}

export async function deleteStandard(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/standards/${id}`, "DELETE");
}

export async function getPmsValues(standardId: string): Promise<PmsValueResponse[]> {
  return fetchWithRefresh<PmsValueResponse[]>(`${API_BASE}/standards/${standardId}/pms`, "GET");
}

export async function setPmsValue(standardId: string, cultivarId: string, pms: number): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/standards/${standardId}/pms/${cultivarId}`, "PUT", { pms });
}

export async function clearPmsValue(standardId: string, cultivarId: string): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/standards/${standardId}/pms/${cultivarId}`, "DELETE");
}
