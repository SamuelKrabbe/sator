import type { UserResponse, UserRequest, UserRoleRequest } from "@/types";
import { fetchWithRefresh } from "@/api/auth";
import { API_BASE } from "@/api/config";

export async function getUsers(): Promise<UserResponse[]> {
  return fetchWithRefresh<UserResponse[]>(`${API_BASE}/users`, "GET");
}

export async function getUsersByRole(role: string): Promise<UserResponse[]> {
  return fetchWithRefresh<UserResponse[]>(`${API_BASE}/users?role=${encodeURIComponent(role)}`, "GET");
}

export async function getUserByEmail(email: string): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${API_BASE}/users?email=${encodeURIComponent(email)}`, "GET");
}

export async function createUser(data: UserRequest): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${API_BASE}/users`, "POST", data);
}

export async function updateUser(id: string, data: UserRequest): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${API_BASE}/users/${id}`, "PATCH", data);
}

export async function updateUserRole(id: string, data: UserRoleRequest): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${API_BASE}/users/${id}/role`, "PATCH", data);
}

export async function deleteUser(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/users/${id}`, "DELETE");
}
