import type { UserResponse, UserRequest, UserRoleRequest } from "@/types";
import { parseResponse, jsonFetch } from "@/api/helpers";

const API_BASE = import.meta.env.VITE_API_BASE;

// --- Users ---

export async function getUsers(): Promise<UserResponse[]> {
  const res = await fetch(`${API_BASE}/users`, { credentials: "include" });
  return parseResponse<UserResponse[]>(res, "Failed to fetch users");
}

export async function getUsersByRole(role: string): Promise<UserResponse[]> {
  const res = await fetch(`${API_BASE}/users?role=${encodeURIComponent(role)}`, {
    credentials: "include",
  });
  return parseResponse<UserResponse[]>(res, "Failed to fetch users by role");
}

export async function getUserByEmail(email: string): Promise<UserResponse> {
  const res = await fetch(`${API_BASE}/users?email=${encodeURIComponent(email)}`, {
    credentials: "include",
  });
  return parseResponse<UserResponse>(res, "User not found");
}

export async function createUser(data: UserRequest): Promise<UserResponse> {
  const res = await jsonFetch(`${API_BASE}/users`, "POST", data);
  return parseResponse<UserResponse>(res, "Failed to create user");
}

export async function updateUser(id: string, data: UserRequest): Promise<UserResponse> {
  const res = await jsonFetch(`${API_BASE}/users/${id}`, "PATCH", data);
  return parseResponse<UserResponse>(res, "Failed to update user");
}

export async function updateUserRole(id: string, data: UserRoleRequest): Promise<UserResponse> {
  const res = await jsonFetch(`${API_BASE}/users/${id}/role`, "PATCH", data);
  return parseResponse<UserResponse>(res, "Failed to update user role");
}

export async function deleteUser(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/users/${id}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? "Failed to delete user");
  }
}

export async function acceptInvite(token: string, password: string): Promise<void> {
  const res = await jsonFetch(`${API_BASE}/auth/accept-invite`, "POST", { token, password });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? "Failed to accept invite");
  }
}
