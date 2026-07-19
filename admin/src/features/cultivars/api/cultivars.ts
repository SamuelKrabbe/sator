import { parseResponse, jsonFetch, API_BASE } from "@/lib/api";
import type { 
  CultivarCreateRequest, 
  CultivarUpdateRequest, 
  CultivarResponse,
  CultivarWithDetailsResponse,
  CultivarDetailsResponse, 
  CultivarDetailsRequest 
} from "@/features/cultivars";
import { fetchWithRefresh } from "@/features/auth";

const ENDPOINT = `${API_BASE}/cultivars`;

// ==========================================
// BASE CULTIVAR ENDPOINTS (Protected)
// ==========================================

export async function getCultivars(): Promise<CultivarResponse[]> {
  const res = await jsonFetch(`${ENDPOINT}`, "GET");
  return parseResponse<CultivarResponse[]>(res, "Failed to fetch cultivars");
}

export async function getCultivarsWithDetails(): Promise<CultivarWithDetailsResponse[]> {
  const res = await jsonFetch(`${ENDPOINT}/detailed`, "GET");
  return parseResponse<CultivarWithDetailsResponse[]>(res, "Failed to fetch detailed cultivars");
}

export async function getCultivarByID(id: string): Promise<CultivarResponse> {
  const res = await jsonFetch(`${ENDPOINT}/${id}`, "GET");
  return parseResponse<CultivarResponse>(res, "Failed to fetch cultivar by id");
}

export async function getCultivarWithDetailsByID(id: string): Promise<CultivarWithDetailsResponse> {
  const res = await jsonFetch(`${ENDPOINT}/${id}/detailed`, "GET");
  return parseResponse<CultivarWithDetailsResponse>(res, "Failed to fetch detailed cultivar by id");
}

export async function createCultivar(data: CultivarCreateRequest): Promise<CultivarResponse> {
  return fetchWithRefresh<CultivarResponse>(`${ENDPOINT}`, "POST", data);
}

export async function updateCultivar(id: string, data: CultivarUpdateRequest): Promise<CultivarResponse> {
  return fetchWithRefresh<CultivarResponse>(`${ENDPOINT}/${id}`, "PATCH", data);
}

export async function deleteCultivar(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${ENDPOINT}/${id}`, "DELETE");
}

// ==========================================
// CULTIVAR DETAILS ENDPOINTS (Protected)
// ==========================================

export async function getCultivarDetailsByCultivarID(cultivarId: string): Promise<CultivarDetailsResponse> {
  const res = await jsonFetch(`${ENDPOINT}/${cultivarId}/details`, "GET");
  return parseResponse<CultivarDetailsResponse>(res, "Failed to fetch cultivar details by cultivar id");
}

export async function createCultivarDetails(cultivarId: string, data: CultivarDetailsRequest): Promise<CultivarDetailsResponse> {
  return fetchWithRefresh<CultivarDetailsResponse>(`${ENDPOINT}/${cultivarId}/details`, "POST", data);
}

export async function updateCultivarDetails(cultivarId: string, data: CultivarDetailsRequest): Promise<CultivarDetailsResponse> {
  return fetchWithRefresh<CultivarDetailsResponse>(`${ENDPOINT}/${cultivarId}/details`, "PATCH", data);
}

export async function deleteCultivarDetails(cultivarId: string): Promise<void> {
  return fetchWithRefresh<void>(`${ENDPOINT}/${cultivarId}/details`, "DELETE");
}
