import { useCallback, useEffect, useState, type ReactNode } from "react"
import {
  LanguageContext,
  LANGUAGE_STORAGE_KEY,
  LOCALE_BY_LANGUAGE,
  detectLanguage,
  dictionaries,
  interpolate,
  lookup,
  type Language,
  type DictKey,
} from "./LanguageContext"

function isLanguage(value: string | null): value is Language {
  return value === "pt" || value === "en" || value === "es"
}

function getInitialLanguage(): Language {
  if (typeof window === "undefined") return "pt"
  const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY)
  return isLanguage(stored) ? stored : detectLanguage()
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(getInitialLanguage)

  // index.html's boot script sets this for the first paint; this keeps it true
  // after a switch, so screen readers and translation prompts follow the choice.
  useEffect(() => {
    document.documentElement.lang = LOCALE_BY_LANGUAGE[language]
  }, [language])

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next)
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next)
  }, [])

  const t = useCallback(
    (key: DictKey, params?: Record<string, string | number>) =>
      interpolate(lookup(dictionaries[language], key), params),
    [language]
  )

  return (
    <LanguageContext.Provider
      value={{ language, locale: LOCALE_BY_LANGUAGE[language], setLanguage, t }}
    >
      {children}
    </LanguageContext.Provider>
  )
}
