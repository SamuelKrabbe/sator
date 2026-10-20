import { parseResponse, jsonFetch, API_BASE } from "@/lib/api";
import type { AuthBrandResponse } from "@/features/partners";

const ENDPOINT = `${API_BASE}/auth`;

export class SessionExpiredError extends Error {
  constructor() {
    super("Session expired");
    this.name = "SessionExpiredError";
  }
}

interface LoginPayload {
  code: string;
}

// Deduplicates concurrent refresh calls into a single in-flight request. Only a 401
// means the session is over: a 403 carries why, and anything else is transient, so
// both throw rather than signing the seller out.
let refreshPromise: Promise<boolean> | null = null;
async function refresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = jsonFetch(`${ENDPOINT}/brand/refresh`, "POST")
      .then(async (r) => {
        if (r.status === 401) return false;
        await parseResponse<void>(r, "Failed to refresh session");
        return true;
      })
      .finally(() => (refreshPromise = null));
  }
  return refreshPromise;
}

// For callers that cannot carry a 401 of their own — EventSource, which sends
// no header and cannot retry a handshake.
export function refreshSession(): Promise<boolean> {
  return refresh();
}

export async function withRefresh(fn: () => Promise<Response>): Promise<Response> {
  const res = await fn();
  if (res.status !== 401) return res;
  const refreshed = await refresh();
  // A refresh that lost a race to another tab still leaves that tab's session in the
  // cookie jar, so only a second 401 means this one is over.
  const retried = await fn();
  if (!refreshed && retried.status === 401) throw new SessionExpiredError();
  return retried;
}

export async function login(payload: LoginPayload): Promise<AuthBrandResponse | null> {
  // Sent so staff can sanity-check the approximate, IP-derived location the
  // backend stores against it. Free and prompt-free, unlike geolocation.
  const body = { ...payload, client_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  const res = await jsonFetch(`${ENDPOINT}/brand/login`, "POST", body);
  return parseResponse<AuthBrandResponse>(res, "Failed to login");
}

export async function logout(): Promise<void> {
  try {
    const res = await withRefresh(() => jsonFetch(`${ENDPOINT}/brand/logout`, "POST"));
    await parseResponse<void>(res, "Failed to logout");
  } catch (e) {
    // A dead session is the end state logout wants, so only unexpected failures
    // propagate.
    if (e instanceof SessionExpiredError) return;
    throw e;
  }
}

export async function getMe(): Promise<AuthBrandResponse | null> {
  try {
    const res = await withRefresh(() => jsonFetch(`${ENDPOINT}/brand/me`, "GET"));
    return parseResponse<AuthBrandResponse>(res, "Unauthenticated");
  } catch (e) {
    if (e instanceof SessionExpiredError) return null;
    throw e;
  }
}

export async function fetchWithRefresh<T>(
  url: string,
  method: string,
  data?: unknown,
  onResponse?: (res: Response) => void
): Promise<T> {
  const res = await withRefresh(() => jsonFetch(url, method, data));
  onResponse?.(res);
  return parseResponse<T>(res, "Request failed");
}
