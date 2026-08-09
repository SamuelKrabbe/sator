"use client"

import type { IconButtonProps } from "@chakra-ui/react"
import { ClientOnly, IconButton, Skeleton } from "@chakra-ui/react"
import { ThemeProvider, useTheme } from "next-themes"
import type { ThemeProviderProps } from "next-themes"
import * as React from "react"
import { MdDarkMode, MdLightMode } from "react-icons/md"
import { useColorMode } from "./use-color-mode"

export type ColorModeProviderProps = ThemeProviderProps

// The mobile status bar is painted from <meta name="theme-color">, which is
// static HTML and cannot know about the in-app theme toggle — so it stayed
// white behind a dark app. These match the Header's `surface` background.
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

type ColorModeButtonProps = Omit<IconButtonProps, "aria-label">

export const ColorModeButton = React.forwardRef<
  HTMLButtonElement,
  ColorModeButtonProps
>(function ColorModeButton(props, ref) {
  const { toggleColorMode } = useColorMode()
  return (
    <ClientOnly fallback={<Skeleton boxSize="9" />}>
      <IconButton
        onClick={toggleColorMode}
        variant="ghost"
        aria-label="Toggle color mode"
        size="sm"
        ref={ref}
        {...props}
        css={{
          _icon: {
            width: "5",
            height: "5",
          },
        }}
      >
        <ColorModeIcon />
      </IconButton>
    </ClientOnly>
  )
})

