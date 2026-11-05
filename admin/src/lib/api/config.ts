declare const __APP_VERSION__: string
const major = __APP_VERSION__.split('.')[0]
const base = import.meta.env.VITE_API_BASE ?? '' // "https://url-do-backend" ou "" para proxy
export const API_BASE = `${base}/api/v${major}`

export function apiURL(path: string): URL {
  const absolute = API_BASE.startsWith("http") ? API_BASE : window.location.origin + API_BASE
  return new URL(path, absolute)
}
