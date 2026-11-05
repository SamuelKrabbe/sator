import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";
import type {
  PartnerBrand,
  CreatePartnerBrandRequest,
  UpdatePartnerBrandRequest,
  LoginAnalyticsBreakdown,
} from "@/features/partners";

const ENDPOINT = `${API_BASE}/partner-brands`;

export async function getAllPartnerBrands(): Promise<PartnerBrand[]> {
  return fetchWithRefresh<PartnerBrand[]>(ENDPOINT, "GET");
}

export async function createPartnerBrand(data: CreatePartnerBrandRequest): Promise<PartnerBrand> {
  return fetchWithRefresh<PartnerBrand>(ENDPOINT, "POST", data);
}

export async function updatePartnerBrand(id: string, data: UpdatePartnerBrandRequest): Promise<PartnerBrand> {
  return fetchWithRefresh<PartnerBrand>(`${ENDPOINT}/${id}`, "PATCH", data);
}

export async function deletePartnerBrand(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${ENDPOINT}/${id}`, "DELETE");
}

export async function suggestPartnerBrandCode(): Promise<string> {
  const json = await fetchWithRefresh<{ code: string }>(`${ENDPOINT}/code/suggest`, "GET");
  return json.code;
}

export async function getPartnerBrandLoginAnalytics(id: string): Promise<LoginAnalyticsBreakdown[]> {
  return fetchWithRefresh<LoginAnalyticsBreakdown[]>(`${ENDPOINT}/${id}/login-analytics`, "GET");
}

/** Libera um código de teste para um login no app, por dez minutos. */
export async function unlockPartnerBrandLogin(id: string): Promise<{ unlocked_until: string }> {
  return fetchWithRefresh<{ unlocked_until: string }>(`${ENDPOINT}/${id}/unlock-login`, "POST");
}
