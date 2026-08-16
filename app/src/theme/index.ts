import { createSystem, defaultConfig, defineConfig } from "@chakra-ui/react"
import { breakpoints, tokens, textStyles } from "./tokens"
import { semanticTokens } from "./semantic"
import { slotRecipes } from "./recipes"

const config = defineConfig({
  globalCss: {
    "html, body": {
      margin: 0,
      padding: 0,
      backgroundColor: "bg",
      color: "text",
      fontFamily: "body",
      // Chrome on Android claims a downward drag at the top for pull-to-refresh, which
      // stole the sheet-close gesture on a real device. DevTools never reproduces it.
      overscrollBehaviorY: "none",
    },
    "#root": {
      // Gutters belong to each route's Container; here they double-padded every screen.
      // The insets stay — they guard the landscape notch.
      paddingLeft: "env(safe-area-inset-left)",
      paddingRight: "env(safe-area-inset-right)",
    },
    "*": {
      boxSizing: "border-box",
      colorScheme: { _light: "light", _dark: "dark" },
    },
    // Green appears here despite being reserved elsewhere: a focus ring is
    // state, not decoration. focus-visible only — a mouse click must not ring.
    "*:focus-visible": {
      outlineWidth: "2px",
      outlineStyle: "solid",
      outlineColor: "primary",
      outlineOffset: "2px",
    },
    // Collapsed, not cancelled: dialogs wait on animationend to unmount, so
    // animation: none leaves them open forever.
    "*, *::before, *::after": {
      "@media (prefers-reduced-motion: reduce)": {
        animationDuration: "0.01ms !important",
        animationIterationCount: "1 !important",
        transitionDuration: "0.01ms !important",
        scrollBehavior: "auto !important",
      },
    },
  },
  theme: {
    breakpoints,
    tokens,
    semanticTokens,
    textStyles,
    slotRecipes,
  },
})

export const system = createSystem(defaultConfig, config)
