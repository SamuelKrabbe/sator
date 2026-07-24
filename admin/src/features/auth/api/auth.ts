import { parseResponse, jsonFetch, multipartFetch, API_BASE } from "@/lib/api";
import { type AuthUserResponse, type UserResponse } from "@/features/users";
import { LANGUAGE_STORAGE_KEY, type Language } from "@/i18n";

const ENDPOINT = `${API_BASE}/auth`;

function isLanguage(value: string | null): value is Language {
  return value === "pt" || value === "en" || value === "es";
}

// Mirrors LanguageProvider's getInitialLanguage — read directly from
// localStorage rather than the React context, since these are plain
// fetch functions called outside of any component.
function currentLang(): Language {
  if (typeof window === "undefined") return "pt";
  const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  return isLanguage(stored) ? stored : "pt";
}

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

// Protected

export async function logout(): Promise<void> {
  try {
    const res = await withRefresh(() => jsonFetch(`${ENDPOINT}/logout`, "POST"));
    await parseResponse<void>(res, "Failed to logout");
  } catch (e) {
    // The access token was expired and the refresh token is gone too — the
    // session is already dead server-side, which is exactly the end state
    // logout wants. Only a genuinely unexpected failure should propagate.
    if (e instanceof SessionExpiredError) return;
    throw e;
  }
}

export async function getMe(): Promise<AuthUserResponse | null> {
  try {
    const res = await withRefresh(() => jsonFetch(`${ENDPOINT}/me`, "GET"));
    return parseResponse<UserResponse>(res, "Unauthenticated");
  } catch (e) {
    if (e instanceof SessionExpiredError) return null;
    throw e;
  }
}

// Public

export async function login(payload: LoginPayload): Promise<UserResponse> {
  const res = await jsonFetch(`${ENDPOINT}/login`, "POST", payload);
  return parseResponse<UserResponse>(res, "Failed to login");
}

export async function acceptInvite(token: string, password: string): Promise<void> {
  const res = await jsonFetch(`${ENDPOINT}/accept-invite`, "POST", { token, password });
  await parseResponse<void>(res, "Failed to accept invite");
}

export async function forgotPassword(email: string): Promise<void> {
  const res = await jsonFetch(`${ENDPOINT}/forgot-password`, "POST", {
    email,
    appURL: window.location.origin,
    lang: currentLang(),
  });
  await parseResponse<void>(res, "Failed to request password reset");
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const res = await jsonFetch(`${ENDPOINT}/reset-password`, "POST", { token, password });
  await parseResponse<void>(res, "Failed to reset password");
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

export async function fetchWithRefresh<T>(
  url: string,
  method: string,
  data?: unknown
): Promise<T> {
  const res = await withRefresh(() => jsonFetch(url, method, data));
  return parseResponse<T>(res, "Request failed");
}

export async function fetchMultipartWithRefresh<T>(
  url: string,
  method: string,
  formData: FormData
): Promise<T> {
  const res = await withRefresh(() => multipartFetch(url, method, formData));
  return parseResponse<T>(res, "Request failed");
}
