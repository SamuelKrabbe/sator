import { API_BASE } from "@/lib/api";
import type {
  CultivarCreateRequest,
  CultivarUpdateRequest,
  CultivarResponse,
  CultivarWithDetailsResponse,
  CultivarDetailsResponse,
  CultivarDetailsRequest,
  SpeciesOption,
  PastoCertoReadResult
} from "@/features/cultivars";
import { fetchWithRefresh } from "@/features/auth";

const ENDPOINT = `${API_BASE}/cultivars`;

export async function getCultivars(): Promise<CultivarResponse[]> {
  return fetchWithRefresh<CultivarResponse[]>(`${ENDPOINT}`, "GET");
}

export async function getCultivarSpecies(): Promise<SpeciesOption[]> {
  return fetchWithRefresh<SpeciesOption[]>(`${ENDPOINT}/species`, "GET");
}

export async function getCultivarsWithDetails(): Promise<CultivarWithDetailsResponse[]> {
  return fetchWithRefresh<CultivarWithDetailsResponse[]>(`${ENDPOINT}/detailed`, "GET");
}

export async function getCultivarByID(id: string): Promise<CultivarResponse> {
  return fetchWithRefresh<CultivarResponse>(`${ENDPOINT}/${id}`, "GET");
}

export async function getCultivarWithDetailsByID(id: string): Promise<CultivarWithDetailsResponse> {
  return fetchWithRefresh<CultivarWithDetailsResponse>(`${ENDPOINT}/${id}/detailed`, "GET");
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

export async function getCultivarDetailsByCultivarID(cultivarId: string): Promise<CultivarDetailsResponse> {
  return fetchWithRefresh<CultivarDetailsResponse>(`${ENDPOINT}/${cultivarId}/details`, "GET");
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

/** Abre a página num navegador no servidor: ~10s, até 45s quando o reader está acordando. */
export async function readPastoCerto(url: string): Promise<PastoCertoReadResult> {
  return fetchWithRefresh<PastoCertoReadResult>(`${API_BASE}/pasto-certo/read`, "POST", { url });
}
