import { createContext, useContext } from "react"
import { pt } from "./translations/pt"
import { en } from "./translations/en"
import { es } from "./translations/es"

export type Language = "pt" | "en" | "es"

export const dictionaries = { pt, en, es } as const

type Dict = typeof pt
type DictSection = keyof Dict
export type DictKey = { [S in DictSection]: `${S}.${Extract<keyof Dict[S], string>}` }[DictSection]

export const LOCALE_BY_LANGUAGE: Record<Language, string> = {
  pt: "pt-BR",
  en: "en-US",
  es: "es-ES",
}

export const LANGUAGE_STORAGE_KEY = "sator-admin-language"

export function detectLanguage(): Language {
  if (typeof navigator === "undefined") return "pt"
  const nav = navigator.language?.toLowerCase() ?? ""
  if (nav.startsWith("es")) return "es"
  if (nav.startsWith("pt")) return "pt"
  return "en"
}

export function lookup(dict: Dict, key: DictKey): string {
  const [section, prop] = key.split(".") as [DictSection, string]
  return (dict[section] as Record<string, string>)[prop]
}

export function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template
  return template.replace(/{{(\w+)}}/g, (_, name) => String(params[name] ?? ""))
}

interface LanguageContextValue {
  language: Language
  locale: string
  setLanguage: (language: Language) => void
  t: (key: DictKey, params?: Record<string, string | number>) => string
}

export const LanguageContext = createContext<LanguageContextValue>({
  language: "pt",
  locale: LOCALE_BY_LANGUAGE.pt,
  setLanguage: () => {},
  t: (key) => lookup(dictionaries.pt, key),
})

export function useLanguage() {
  return useContext(LanguageContext)
}
