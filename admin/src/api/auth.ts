import { parseResponse, jsonFetch } from "@/api/helpers";
import { API_BASE } from "@/api/config";
import type { UserResponse } from "@/types";

export class SessionExpiredError extends Error {
  constructor() {
    super("Session expired");
    this.name = "SessionExpiredError";
  }
}

interface LoginPayload {
  email: string;
  password: string;
}

// interface RegisterPayload {
//   email: string;
//   password: string;
//   role: string;
// }

// Deduplicates concurrent refresh calls into a single in-flight request
let refreshPromise: Promise<boolean> | null = null;
async function refresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = jsonFetch(`${API_BASE}/auth/refresh`, "POST")
      .then((r) => r.ok)
      .finally(() => (refreshPromise = null));
  }
  return refreshPromise;
}

export async function withRefresh(fn: () => Promise<Response>): Promise<Response> {
  const res = await fn();
  if (res.status !== 401) return res;
  const refreshed = await refresh();
  if (!refreshed) throw new SessionExpiredError();
  return fn();
}

// Protected
export async function login(payload: LoginPayload): Promise<void> {
  const res = await jsonFetch(`${API_BASE}/auth/login`, "POST", payload);
  await parseResponse<void>(res, "Failed to login");
}

// There is no /register endpoint exposed anymore, just for backend internal usage
// export async function register(payload: RegisterPayload): Promise<void> {
//   const res = await jsonFetch(`${API_BASE}/auth/register`, "POST", payload);
//   await parseResponse<void>(res, "Failed to register");
// }

// Public
export async function logout(): Promise<void> {
  const res = await jsonFetch(`${API_BASE}/auth/logout`, "POST");
  await parseResponse<void>(res, "Failed to logout");
}

export async function acceptInvite(token: string, password: string): Promise<void> {
  const res = await jsonFetch(`${API_BASE}/auth/accept-invite`, "POST", { token, password });
  await parseResponse<void>(res, "Failed to accept invite");
}

export async function getMe(): Promise<UserResponse | null> {
  try {
    const res = await withRefresh(() => jsonFetch(`${API_BASE}/auth/me`, "GET"));
    return parseResponse<UserResponse>(res, "Unauthenticated");
  } catch (e) {
    if (e instanceof SessionExpiredError) return null;
    throw e;
  }
}

export async function fetchWithRefresh<T>(
  url: string,
  method: string,
  data?: unknown
): Promise<T> {
  const res = await withRefresh(() => jsonFetch(url, method, data));
  return parseResponse<T>(res, "Request failed");
}
