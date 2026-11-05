"use client"

// Separado de color-mode.tsx para aquele arquivo exportar só componentes: um hook exportado ao
// lado deles quebra o Fast Refresh do módulo inteiro.
import { useTheme } from "next-themes"

export type ColorMode = "light" | "dark"

export interface UseColorModeReturn {
  colorMode: ColorMode
  setColorMode: (colorMode: ColorMode) => void
  toggleColorMode: () => void
}

export function useColorMode(): UseColorModeReturn {
  const { resolvedTheme, setTheme, forcedTheme } = useTheme()
  const colorMode = forcedTheme || resolvedTheme
  const toggleColorMode = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark")
  }
  return {
    colorMode: colorMode as ColorMode,
    setColorMode: setTheme,
    toggleColorMode,
  }
}

export type ThemePreference = "light" | "dark" | "system"

export interface UseThemePreferenceReturn {
  themePreference: ThemePreference
  setThemePreference: (preference: ThemePreference) => void
}

/** Diferente de useColorMode, que reduz "system" a light ou dark e por isso não preserva a
    escolha real do usuário. */
export function useThemePreference(): UseThemePreferenceReturn {
  const { theme, setTheme } = useTheme()
  return {
    themePreference: (theme ?? "system") as ThemePreference,
    setThemePreference: setTheme,
  }
}

