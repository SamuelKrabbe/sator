import { API_BASE, ApiError } from "@/lib/api";
import { fetchWithRefresh, fetchMultipartWithRefresh } from "@/features/auth";
import type { Brand, CreateBrandRequest, UpdateBrandRequest, DefaultBrsBrandInfo } from "@/features/partners";

const PARTNERS_ENDPOINT = `${API_BASE}/partners`;
const BRANDS_ENDPOINT = `${API_BASE}/brands`;

export async function getAllBrands(): Promise<Brand[]> {
  return fetchWithRefresh<Brand[]>(BRANDS_ENDPOINT, "GET");
}

export async function getBrandByID(id: string): Promise<Brand> {
  return fetchWithRefresh<Brand>(`${BRANDS_ENDPOINT}/${id}`, "GET");
}

export function toBrandFormData(data: CreateBrandRequest | UpdateBrandRequest): FormData {
  const form = new FormData();
  if ("partner_id" in data && data.partner_id !== undefined) form.set("partner_id", data.partner_id);
  if (data.name !== undefined) form.set("name", data.name);
  if (data.logo) form.set("logo", data.logo);
  if (data.logo_plate !== undefined) form.set("logo_plate", data.logo_plate);
  if (data.can_sell_brs !== undefined) form.set("can_sell_brs", String(data.can_sell_brs));
  if (data.is_default_brs_brand !== undefined) form.set("is_default_brs_brand", String(data.is_default_brs_brand));
  return form;
}

export async function createBrand(partnerId: string, data: CreateBrandRequest): Promise<Brand> {
  return fetchMultipartWithRefresh<Brand>(`${PARTNERS_ENDPOINT}/${partnerId}/brands`, "POST", toBrandFormData(data));
}

export async function updateBrand(id: string, data: UpdateBrandRequest): Promise<Brand> {
  return fetchMultipartWithRefresh<Brand>(`${BRANDS_ENDPOINT}/${id}`, "PATCH", toBrandFormData(data));
}

export async function deleteBrand(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${BRANDS_ENDPOINT}/${id}`, "DELETE");
}

/** null quando nenhuma marca é a padrão (o backend responde 404). */
export async function getDefaultBrsBrandInfo(): Promise<DefaultBrsBrandInfo | null> {
  try {
    return await fetchWithRefresh<DefaultBrsBrandInfo>(`${BRANDS_ENDPOINT}/default-brs-brand`, "GET");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}
