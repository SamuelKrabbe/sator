import { API_BASE } from "@/lib/api";
import { fetchWithRefresh, fetchMultipartWithRefresh } from "@/features/auth";
import type { CreateCreditRequest, Credit, UpdateCreditRequest } from "../types";

const ENDPOINT = `${API_BASE}/credits`;

export async function getCredits(): Promise<Credit[]> {
  return fetchWithRefresh<Credit[]>(ENDPOINT, "GET");
}

export function toCreditFormData(data: CreateCreditRequest | UpdateCreditRequest): FormData {
  const form = new FormData();
  if ("partner_id" in data) {
    form.set("partner_id", data.partner_id);
    return form;
  }
  if (data.name !== undefined) form.set("name", data.name);
  if (data.logo) form.set("logo", data.logo);
  if (data.logo_plate !== undefined) form.set("logo_plate", data.logo_plate);
  if (data.website_url !== undefined) form.set("website_url", data.website_url);
  return form;
}

export async function createCredit(data: CreateCreditRequest): Promise<Credit> {
  return fetchMultipartWithRefresh<Credit>(ENDPOINT, "POST", toCreditFormData(data));
}

export async function updateCredit(id: string, data: UpdateCreditRequest): Promise<Credit> {
  return fetchMultipartWithRefresh<Credit>(`${ENDPOINT}/${id}`, "PATCH", toCreditFormData(data));
}

export async function deleteCredit(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${ENDPOINT}/${id}`, "DELETE");
}

export async function reorderCredits(ids: string[]): Promise<Credit[]> {
  return fetchWithRefresh<Credit[]>(`${ENDPOINT}/order`, "PUT", { ids });
}
