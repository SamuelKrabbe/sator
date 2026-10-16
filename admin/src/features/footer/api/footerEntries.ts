import { API_BASE } from "@/lib/api";
import { fetchWithRefresh, fetchMultipartWithRefresh } from "@/features/auth";
import type { CreateFooterEntryRequest, FooterEntry, UpdateFooterEntryRequest } from "../types";

const ENDPOINT = `${API_BASE}/footer-entries`;

export async function getFooterEntries(): Promise<FooterEntry[]> {
  return fetchWithRefresh<FooterEntry[]>(ENDPOINT, "GET");
}

export function toFooterEntryFormData(data: CreateFooterEntryRequest | UpdateFooterEntryRequest): FormData {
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

export async function createFooterEntry(data: CreateFooterEntryRequest): Promise<FooterEntry> {
  return fetchMultipartWithRefresh<FooterEntry>(ENDPOINT, "POST", toFooterEntryFormData(data));
}

export async function updateFooterEntry(id: string, data: UpdateFooterEntryRequest): Promise<FooterEntry> {
  return fetchMultipartWithRefresh<FooterEntry>(`${ENDPOINT}/${id}`, "PATCH", toFooterEntryFormData(data));
}

export async function deleteFooterEntry(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${ENDPOINT}/${id}`, "DELETE");
}

export async function reorderFooterEntries(ids: string[]): Promise<FooterEntry[]> {
  return fetchWithRefresh<FooterEntry[]>(`${ENDPOINT}/order`, "PUT", { ids });
}
