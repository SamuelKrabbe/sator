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
      fontFamily:
        "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
    },
    "#root": {
      // Horizontal gutters belong to each route's own Container — applying
      // them here too double-padded every screen. The insets stay: they are
      // the landscape-notch guard.
      paddingLeft: "env(safe-area-inset-left)",
      paddingRight: "env(safe-area-inset-right)",
    },
    "*": {
      boxSizing: "border-box",
      colorScheme: { _light: "light", _dark: "dark" },
    },
    "[data-part='badge']": {
      colorScheme: { _light: "light", _dark: "dark" },
    },
    // Collapsed rather than cancelled: a zeroed-out animation still fires
    // animationend, which Chakra's dialog and drawer wait on to unmount.
    // animation: none would leave them open forever.
    //
    // The @media sits inside the selector rather than wrapping it: only the
    // outer key of globalCss is typed as a free-form selector.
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
