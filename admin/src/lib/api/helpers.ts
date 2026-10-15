export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function parseResponse<T>(res: Response, errorMsg: string): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(body?.error ?? errorMsg, res.status, body?.code);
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

// No Content-Type header: the browser sets multipart/form-data with the
// correct boundary itself when the body is a FormData instance.
export const multipartFetch = (url: string, method: string, formData: FormData) =>
  fetch(url, {
    method,
    credentials: "include",
    body: formData,
  });

