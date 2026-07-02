import type {
  PartnerBrand,
  CreatePartnerBrandRequest,
  UpdatePartnerBrandRequest,
} from "@/features/partners/types";
import { fetchWithRefresh } from "@/features/auth/api";
import { parseResponse, jsonFetch, API_BASE } from "@/lib/api";

const PARTNERS_ENDPOINT = `${API_BASE}/partners`;
const BRANDS_ENDPOINT = `${API_BASE}/partnerbrands`;

// Public

export async function getPartnerBrandByCode(code: string): Promise<PartnerBrand> {
  const res = await jsonFetch(`${BRANDS_ENDPOINT}/code/${code}`, "GET");
  return parseResponse<PartnerBrand>(res, "Failed to fetch partner brand");
}

// Protected

export async function getPartnerBrandByID(id: string): Promise<PartnerBrand> {
  const res = await jsonFetch(`${BRANDS_ENDPOINT}/${id}`, "GET");
  return parseResponse<PartnerBrand>(res, "Failed to fetch partner brand");
}

export async function countPartnerBrands(partnerId: string): Promise<number> {
  const res = await jsonFetch(`${PARTNERS_ENDPOINT}/${partnerId}/brands/count`, "GET");
  const json = await parseResponse<{ count: number }>(res, "Failed to count partner brands");
  return json.count ?? 0;
}

export async function getPartnerBrands(partnerId: string): Promise<PartnerBrand[]> {
  const res = await jsonFetch(`${PARTNERS_ENDPOINT}/${partnerId}/brands`, "GET");
  return parseResponse<PartnerBrand[]>(res, "Failed to fetch partner brands");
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
  const res = await jsonFetch(`${BRANDS_ENDPOINT}/code/suggest`, "GET");
  const json = await parseResponse<{ code: string }>(res, "Failed to suggest partner brand code");
  return json.code;
}
