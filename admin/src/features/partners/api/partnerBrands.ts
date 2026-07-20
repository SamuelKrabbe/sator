import { API_BASE } from "@/lib/api";
import { fetchWithRefresh, fetchMultipartWithRefresh } from "@/features/auth";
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

export async function getPartnerBrands(partnerId: string): Promise<PartnerBrand[]> {
  return fetchWithRefresh<PartnerBrand[]>(`${PARTNERS_ENDPOINT}/${partnerId}/brands`, "GET");
}

function toBrandFormData(data: CreatePartnerBrandRequest | UpdatePartnerBrandRequest): FormData {
  const form = new FormData();
  if (data.name !== undefined) form.set("name", data.name);
  if (data.code !== undefined) form.set("code", data.code);
  if (data.logo) form.set("logo", data.logo);
  return form;
}

export async function createPartnerBrand(
  partnerId: string,
  data: CreatePartnerBrandRequest
): Promise<PartnerBrand> {
  return fetchMultipartWithRefresh<PartnerBrand>(`${PARTNERS_ENDPOINT}/${partnerId}/brands`, "POST", toBrandFormData(data));
}

export async function updatePartnerBrand(
  id: string,
  data: UpdatePartnerBrandRequest
): Promise<PartnerBrand> {
  return fetchMultipartWithRefresh<PartnerBrand>(`${BRANDS_ENDPOINT}/${id}`, "PATCH", toBrandFormData(data));
}

export async function deletePartnerBrand(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${BRANDS_ENDPOINT}/${id}`, "DELETE");
}

export async function suggestPartnerBrandCode(): Promise<string> {
  const json = await fetchWithRefresh<{ code: string }>(`${BRANDS_ENDPOINT}/code/suggest`, "GET");
  return json.code;
}
