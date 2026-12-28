import { createSystem, defaultConfig, defineConfig } from "@chakra-ui/react"
import { breakpoints, tokens, textStyles } from "./tokens"
import { semanticTokens } from "./semantic"
import { slotRecipes } from "./recipes"
import { SIDE_PANE_TOP } from "@/constants/layout"

const config = defineConfig({
  globalCss: {
    "html, body": {
      margin: 0,
      padding: 0,
      backgroundColor: "bg",
      color: "text",
      fontFamily: "body",
      // O Chrome no Android toma um arrasto para baixo no topo como pull-to-refresh, o que
      // roubava o gesto de fechar o sheet num aparelho real. O DevTools nunca reproduz isso.
      overscrollBehaviorY: "none",
    },
    // O foco rola um campo até a borda da caixa, onde o cabeçalho sticky o cobriria.
    body: {
      scrollPaddingTop: { md: SIDE_PANE_TOP },
    },
    "#root": {
      // Gutters são do Container de cada rota; aqui duplicavam o padding de toda tela.
      // Os insets ficam: protegem o notch em paisagem.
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
    // Verde aqui apesar de reservado em outros lugares: anel de foco é estado, não
    // decoração. Só focus-visible: um clique de mouse não pode ganhar anel.
    "*:focus-visible": {
      outlineWidth: "2px",
      outlineStyle: "solid",
      outlineColor: "primary",
      outlineOffset: "2px",
    },
    // Encurtado, não cancelado: diálogos esperam animationend para desmontar, e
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
    slotRecipes,
  },
})

export const system = createSystem(defaultConfig, config)
