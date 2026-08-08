// Extends Error so every existing `catch (err) { err instanceof Error }` site
// keeps working unchanged; the extra fields are additive.
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) {
    super(message);
    this.name = "ApiError";
  }
}

export async function parseResponse<T>(res: Response, errorMsg: string): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(body?.error ?? errorMsg, res.status, body?.code ?? "");
  }
  if (res.status === 204 || res.headers.get("content-length") === "0") {
    return undefined as T;
  }
  const json = await res.json();
  return json.data ?? json;
}

export const jsonFetch = (url: string, method: string, data?: unknown) =>
  fetch(url, {
    method,
    credentials: "include",
    headers: data ? { "Content-Type": "application/json; charset=utf-8" } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });

