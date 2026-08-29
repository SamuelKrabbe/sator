"use client"

// Split out of color-mode.tsx so that file exports components only — a hook
// exported beside them breaks Fast Refresh for the whole module.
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

// Distinct from useColorMode, which resolves "system" down to light or dark
// and so cannot round-trip the user's actual choice.
export function useThemePreference(): UseThemePreferenceReturn {
  const { theme, setTheme } = useTheme()
  return {
    themePreference: (theme ?? "system") as ThemePreference,
    setThemePreference: setTheme,
  }
}

