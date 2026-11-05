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

// Junta refreshes concorrentes numa só requisição. Só 401 encerra a sessão: 403 traz
// o motivo e o resto é transitório, então ambos lançam em vez de deslogar o vendedor.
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

/**
 * Para quem não consegue carregar um 401 próprio: o EventSource não envia header
 * nem repete o handshake.
 */
export function refreshSession(): Promise<boolean> {
  return refresh();
}

export async function withRefresh(fn: () => Promise<Response>): Promise<Response> {
  const res = await fn();
  if (res.status !== 401) return res;
  const refreshed = await refresh();
  // Um refresh que perdeu a corrida para outra aba ainda deixa a sessão dela no
  // cookie jar, então só um segundo 401 encerra esta.
  const retried = await fn();
  if (!refreshed && retried.status === 401) throw new SessionExpiredError();
  return retried;
}

export async function login(payload: LoginPayload): Promise<AuthBrandResponse | null> {
  // Enviado para a equipe conferir a localização aproximada, derivada do IP, que o
  // backend grava. Grátis e sem prompt, ao contrário da geolocalização.
  const body = { ...payload, client_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  const res = await jsonFetch(`${ENDPOINT}/brand/login`, "POST", body);
  return parseResponse<AuthBrandResponse>(res, "Failed to login");
}

export async function logout(): Promise<void> {
  try {
    const res = await withRefresh(() => jsonFetch(`${ENDPOINT}/brand/logout`, "POST"));
    await parseResponse<void>(res, "Failed to logout");
  } catch (e) {
    // Sessão morta é o estado final que o logout quer; só falhas inesperadas propagam.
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
