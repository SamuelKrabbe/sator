import { createSystem, defaultConfig, defineConfig } from "@chakra-ui/react"
import { breakpoints, tokens, textStyles } from "./tokens"
import { semanticTokens } from "./semantic"
import { recipes, slotRecipes } from "./recipes"

const config = defineConfig({
  globalCss: {
    "html, body": {
      margin: 0,
      padding: 0,
      backgroundColor: "bg",
      color: "text",
      fontFamily: "body",
    },
    "#root": {
      // Os gutters são do Container de cada rota; aqui dobravam o padding de toda tela. Os insets
      // ficam: protegem o notch em paisagem.
      paddingLeft: "env(safe-area-inset-left)",
      paddingRight: "env(safe-area-inset-right)",
    },
    "*": {
      boxSizing: "border-box",
      colorScheme: { _light: "light", _dark: "dark" },
    },
    // O navegador dá a seta a botões e rótulos, e nada sob o mouse parecia clicável.
    "button:not(:disabled), label[data-part='item']:not([data-disabled]), label[data-part='root']:not([data-disabled])": {
      cursor: "pointer",
    },
    "[data-part='badge']": {
      colorScheme: { _light: "light", _dark: "dark" },
    },
    // Verde aqui apesar de reservado em outros lugares: anel de foco é estado, não decoração. Só
    // focus-visible: clique de mouse não pode mostrar anel.
    "*:focus-visible": {
      outlineWidth: "2px",
      outlineStyle: "solid",
      outlineColor: "primary",
      outlineOffset: "2px",
    },
    // Encurtadas, não canceladas: os diálogos esperam animationend para desmontar, então
    // animation: none os deixa abertos para sempre.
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
    recipes,
    slotRecipes,
  },
})

export const system = createSystem(defaultConfig, config)
