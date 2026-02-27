import { parseResponse, jsonFetch } from "@/api/helpers";
import type { UserResponse } from "@/types";

const API_BASE = import.meta.env.VITE_API_BASE;

interface AuthResponse {
  auth_token: string;
}

interface LoginPayload {
  email: string;
  password: string;
}

interface RegisterPayload {
  email: string;
  password: string;
  role: string;
}

export async function login(payload: LoginPayload): Promise<AuthResponse> {
  const res = await jsonFetch(`${API_BASE}/auth/login`, "POST", payload);
  return parseResponse<AuthResponse>(res, "Failed to login");
}

export async function register(payload: RegisterPayload): Promise<AuthResponse> {
  const res = await jsonFetch(`${API_BASE}/auth/register`, "POST", payload);
  return parseResponse<AuthResponse>(res, "Failed to register");
}

export async function logout(): Promise<void> {
  await jsonFetch(`${API_BASE}/auth/logout`, "POST");
}

export async function getMe(): Promise<UserResponse> {
  const res = await jsonFetch(`${API_BASE}/auth/me`, "GET");
  return parseResponse<UserResponse>(res, "Unauthenticated");
}
