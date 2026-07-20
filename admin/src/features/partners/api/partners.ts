import { parseResponse, jsonFetch, API_BASE } from "@/lib/api";
import { fetchWithRefresh, fetchMultipartWithRefresh } from "@/features/auth";
import type {
  CreatePartnerRequest,
  UpdatePartnerRequest,
  PartnerResponse,
  ListPartnersRequest
} from "@/features/partners";

const ENDPOINT = `${API_BASE}/partners`;

// Protected
export async function getPartners(data: ListPartnersRequest): Promise<PartnerResponse[]> {
  const params = new URLSearchParams();
  if (data.is_active !== undefined) params.set("is_active", String(data.is_active));

  const res = await jsonFetch(`${ENDPOINT}?${params.toString()}`, "GET");
  return parseResponse<PartnerResponse[]>(res, "Failed to fetch partners");
}

export async function getPartnerByID(id: string): Promise<PartnerResponse> {
  const res = await jsonFetch(`${ENDPOINT}/${id}`, "GET");
  return parseResponse<PartnerResponse>(res, "Failed to fetch partner by id");
}

function toPartnerFormData(data: CreatePartnerRequest | UpdatePartnerRequest): FormData {
  const form = new FormData();
  if (data.name !== undefined) form.set("name", data.name);
  if (data.slug !== undefined) form.set("slug", data.slug);
  if (data.logo) form.set("logo", data.logo);
  if (data.website_url !== undefined) form.set("website_url", data.website_url);
  if (data.description !== undefined) form.set("description", data.description);
  if (data.metadata !== undefined) form.set("metadata", JSON.stringify(data.metadata));
  return form;
}

export async function createPartner(data: CreatePartnerRequest): Promise<PartnerResponse> {
  return fetchMultipartWithRefresh<PartnerResponse>(`${ENDPOINT}`, "POST", toPartnerFormData(data));
}

export async function updatePartner(id: string, data: UpdatePartnerRequest): Promise<PartnerResponse> {
  const form = toPartnerFormData(data);
  if (data.is_active !== undefined) form.set("is_active", String(data.is_active));
  return fetchMultipartWithRefresh<PartnerResponse>(`${ENDPOINT}/${id}`, "PATCH", form);
}

export async function deletePartner(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${ENDPOINT}/${id}`, "DELETE");
}
