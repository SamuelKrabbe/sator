"use client"

import { ThemeProvider, useTheme } from "next-themes"
import type { ThemeProviderProps } from "next-themes"
import * as React from "react"
import { MdDarkMode, MdLightMode } from "react-icons/md"
import { useColorMode } from "./use-color-mode"

export type ColorModeProviderProps = ThemeProviderProps

// The status bar reads a static meta tag that cannot know about the in-app toggle.
// These match the Header's surface background.
const THEME_COLOR = { light: "#FFFFFF", dark: "#232924" } as const

function ThemeColorMeta() {
  const { resolvedTheme } = useTheme()
  React.useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    meta?.setAttribute("content", THEME_COLOR[resolvedTheme === "dark" ? "dark" : "light"])
  }, [resolvedTheme])
  return null
}

export function ColorModeProvider({ children, ...props }: ColorModeProviderProps) {
  return (
    <ThemeProvider attribute="class" disableTransitionOnChange {...props}>
      <ThemeColorMeta />
      {children}
    </ThemeProvider>
  )
}

export function ColorModeIcon() {
  const { colorMode } = useColorMode()
  return colorMode === "dark" ? <MdDarkMode /> : <MdLightMode />
}

