import { parseResponse, jsonFetch, API_BASE } from "@/lib/api";
import type { PartnerBrand } from "@/features/partners";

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

