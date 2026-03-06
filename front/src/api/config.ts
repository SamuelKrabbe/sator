export const API_BASE = import.meta.env.VITE_API_BASE as string;

export function apiURL(path: string): URL {
  const absolute = API_BASE.startsWith("http") ? API_BASE : window.location.origin + API_BASE;
  return new URL(path, absolute);
}
