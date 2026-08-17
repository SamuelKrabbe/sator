import { API_BASE, ApiError } from "@/lib/api";
import { fetchWithRefresh, fetchMultipartWithRefresh } from "@/features/auth";
import type {
  PartnerBrand,
  CreatePartnerBrandRequest,
  UpdatePartnerBrandRequest,
  DefaultBrsBrandInfo,
  LoginAnalyticsBreakdown
} from "@/features/partners";

const PARTNERS_ENDPOINT = `${API_BASE}/partners`;
const BRANDS_ENDPOINT = `${API_BASE}/partnerbrands`;

export async function getPartnerBrandByID(id: string): Promise<PartnerBrand> {
  return fetchWithRefresh<PartnerBrand>(`${BRANDS_ENDPOINT}/${id}`, "GET");
}

export async function getAllPartnerBrands(): Promise<PartnerBrand[]> {
  return fetchWithRefresh<PartnerBrand[]>(`${BRANDS_ENDPOINT}`, "GET");
}

function toBrandFormData(data: CreatePartnerBrandRequest | UpdatePartnerBrandRequest): FormData {
  const form = new FormData();
  if (data.name !== undefined) form.set("name", data.name);
  if (data.code !== undefined) form.set("code", data.code);
  if (data.logo) form.set("logo", data.logo);
  if ("can_sell_brs" in data && data.can_sell_brs !== undefined) {
    form.set("can_sell_brs", String(data.can_sell_brs));
  }
  if ("is_default_brs_brand" in data && data.is_default_brs_brand !== undefined) {
    form.set("is_default_brs_brand", String(data.is_default_brs_brand));
  }
  if ("revoke_sessions" in data && data.revoke_sessions !== undefined) {
    form.set("revoke_sessions", String(data.revoke_sessions));
  }
  return form;
}

// Tells staff which brand currently holds is_default_brs_brand; null when no
// brand holds it (the backend 404s in that case).
export async function getDefaultBrsBrandInfo(): Promise<DefaultBrsBrandInfo | null> {
  try {
    return await fetchWithRefresh<DefaultBrsBrandInfo>(`${BRANDS_ENDPOINT}/default-brs-brand`, "GET");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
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

// Separate from a code edit on purpose: this is always deliberate, while a code
// edit is often a typo fix.
export async function revokeBrandSessions(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${BRANDS_ENDPOINT}/${id}/revoke-sessions`, "POST");
}

export async function deletePartnerBrand(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${BRANDS_ENDPOINT}/${id}`, "DELETE");
}

export async function suggestPartnerBrandCode(): Promise<string> {
  const json = await fetchWithRefresh<{ code: string }>(`${BRANDS_ENDPOINT}/code/suggest`, "GET");
  return json.code;
}

export async function getBrandLoginAnalytics(brandId: string): Promise<LoginAnalyticsBreakdown[]> {
  return fetchWithRefresh<LoginAnalyticsBreakdown[]>(`${BRANDS_ENDPOINT}/${brandId}/login-analytics`, "GET");
}
