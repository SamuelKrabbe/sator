import { parseResponse, jsonFetch, API_BASE } from "@/lib/api";
import type { UserResponse } from "@/features/users/types";

const ENDPOINT = `${API_BASE}/auth`;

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

// Deduplicates concurrent refresh calls into a single in-flight request
let refreshPromise: Promise<boolean> | null = null;
async function refresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = jsonFetch(`${ENDPOINT}/refresh`, "POST")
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
  const res = await jsonFetch(`${ENDPOINT}/login`, "POST", payload);
  await parseResponse<void>(res, "Failed to login");
}

// Public
export async function logout(): Promise<void> {
  const res = await jsonFetch(`${ENDPOINT}/logout`, "POST");
  await parseResponse<void>(res, "Failed to logout");
}

export async function acceptInvite(token: string, password: string): Promise<void> {
  const res = await jsonFetch(`${ENDPOINT}/accept-invite`, "POST", { token, password });
  await parseResponse<void>(res, "Failed to accept invite");
}

export async function getMe(): Promise<UserResponse | null> {
  try {
    const res = await withRefresh(() => jsonFetch(`${ENDPOINT}/me`, "GET"));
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
