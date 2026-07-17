import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";
import type { 
  PartnerBrand, 
  CreatePartnerBrandRequest, 
  UpdatePartnerBrandRequest 
} from "@/features/partners";

const PARTNERS_ENDPOINT = `${API_BASE}/partners`;
const BRANDS_ENDPOINT = `${API_BASE}/partnerbrands`;

// Protected

export async function getPartnerBrandByID(id: string): Promise<PartnerBrand> {
  return fetchWithRefresh<PartnerBrand>(`${BRANDS_ENDPOINT}/${id}`, "GET");
}

export async function countPartnerBrands(partnerId: string): Promise<number> {
  const json = await fetchWithRefresh<{ count: number }>(
    `${PARTNERS_ENDPOINT}/${partnerId}/brands/count`, 
    "GET"
  );
  return json.count ?? 0;
}

export async function getPartnerBrands(partnerId: string): Promise<PartnerBrand[]> {
  return fetchWithRefresh<PartnerBrand[]>(`${PARTNERS_ENDPOINT}/${partnerId}/brands`, "GET");
}

export async function createPartnerBrand(
  partnerId: string, 
  data: CreatePartnerBrandRequest
): Promise<PartnerBrand> {
  return fetchWithRefresh<PartnerBrand>(`${PARTNERS_ENDPOINT}/${partnerId}/brands`, "POST", data);
}

export async function updatePartnerBrand(
  id: string, 
  data: UpdatePartnerBrandRequest
): Promise<PartnerBrand> {
  return fetchWithRefresh<PartnerBrand>(`${BRANDS_ENDPOINT}/${id}`, "PATCH", data);
}

export async function deletePartnerBrand(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${BRANDS_ENDPOINT}/${id}`, "DELETE");
}

export async function suggestPartnerBrandCode(): Promise<string> {
  const json = await fetchWithRefresh<{ code: string }>(`${BRANDS_ENDPOINT}/code/suggest`, "GET");
  return json.code;
}
