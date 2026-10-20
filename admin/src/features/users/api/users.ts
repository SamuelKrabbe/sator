import { API_BASE } from "@/lib/api";
import type { UserResponse, CreateUserRequest, UpdateUserRequest } from "@/features/users";
import { fetchWithRefresh, fetchMultipartWithRefresh } from "@/features/auth";
import { LANGUAGE_STORAGE_KEY, type Language } from "@/i18n";

const ENDPOINT = `${API_BASE}/users`;

function isLanguage(value: string | null): value is Language {
  return value === "pt" || value === "en" || value === "es";
}

function currentLang(): Language {
  if (typeof window === "undefined") return "pt";
  const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  return isLanguage(stored) ? stored : "pt";
}

export async function getUsers(): Promise<UserResponse[]> {
  return fetchWithRefresh<UserResponse[]>(`${ENDPOINT}`, "GET");
}

export async function getUserByEmail(email: string): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${ENDPOINT}?email=${encodeURIComponent(email)}`, "GET");
}

export async function createUser(data: CreateUserRequest): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${ENDPOINT}`, "POST", {
    ...data,
    appURL: window.location.origin,
    lang: currentLang(),
  });
}

export async function resendInvite(id: string): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${ENDPOINT}/${id}/invite`, "POST", {
    appURL: window.location.origin,
    lang: currentLang(),
  });
}

export async function updateUser(id: string, data: UpdateUserRequest): Promise<UserResponse> {
  const form = new FormData();
  if (data.name !== undefined && data.name !== null) form.set("name", data.name);
  if (data.email !== undefined && data.email !== null) form.set("email", data.email);
  if (data.password !== undefined && data.password !== null) form.set("password", data.password);
  if (data.current_password) form.set("current_password", data.current_password);
  if (data.avatar) form.set("avatar", data.avatar);
  if (data.remove_avatar) form.set("remove_avatar", "true");
  return fetchMultipartWithRefresh<UserResponse>(`${ENDPOINT}/${id}`, "PATCH", form);
}

export async function deleteUser(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${ENDPOINT}/${id}`, "DELETE");
}

export async function promoteUser(id: string): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${ENDPOINT}/${id}/promote`, "PATCH");
}

export async function demoteUser(id: string): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${ENDPOINT}/${id}/demote`, "PATCH");
}
