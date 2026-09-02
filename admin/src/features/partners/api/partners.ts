import { API_BASE } from "@/lib/api";
import { fetchWithRefresh, fetchMultipartWithRefresh } from "@/features/auth";
import type {
  CreatePartnerRequest,
  UpdatePartnerRequest,
  PartnerResponse,
  ListPartnersRequest
} from "@/features/partners";

const ENDPOINT = `${API_BASE}/partners`;

export async function getPartners(data: ListPartnersRequest): Promise<PartnerResponse[]> {
  const params = new URLSearchParams();
  if (data.is_active !== undefined) params.set("is_active", String(data.is_active));

  return fetchWithRefresh<PartnerResponse[]>(`${ENDPOINT}?${params.toString()}`, "GET");
}

export async function getPartnerByID(id: string): Promise<PartnerResponse> {
  return fetchWithRefresh<PartnerResponse>(`${ENDPOINT}/${id}`, "GET");
}

export function toPartnerFormData(data: CreatePartnerRequest | UpdatePartnerRequest): FormData {
  const form = new FormData();
  if (data.name !== undefined) form.set("name", data.name);
  if (data.slug !== undefined) form.set("slug", data.slug);
  if (data.logo) form.set("logo", data.logo);
  if (data.logo_plate !== undefined) form.set("logo_plate", data.logo_plate);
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
