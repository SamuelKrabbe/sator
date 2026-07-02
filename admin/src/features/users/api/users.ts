import type { UserResponse, CreateUserRequest, UpdateUserRequest } from "@/features/users/types";
import { fetchWithRefresh } from "@/features/auth/api";
import { API_BASE } from "@/lib/api";

const ENDPOINT = `${API_BASE}/users`;

export async function getUsers(): Promise<UserResponse[]> {
  return fetchWithRefresh<UserResponse[]>(`${ENDPOINT}`, "GET");
}

export async function getUserByEmail(email: string): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${ENDPOINT}?email=${encodeURIComponent(email)}`, "GET");
}

export async function createUser(data: CreateUserRequest): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${ENDPOINT}`, "POST", data);
}

export async function updateUser(id: string, data: UpdateUserRequest): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${ENDPOINT}/${id}`, "PATCH", data);
}

export async function deleteUser(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${ENDPOINT}/${id}`, "DELETE");
}
