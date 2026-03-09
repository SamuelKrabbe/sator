export function getUserLocale(): string {
  if (typeof navigator === "undefined") return "pt-BR"

  return navigator.language || "pt-BR"
}

export const APP_LOCALE =
  import.meta.env.VITE_DEV
    ? "pt-BR"
    : getUserLocale()
