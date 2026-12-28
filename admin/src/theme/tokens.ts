// Escalas primitivas. Idêntico byte a byte em app/ e admin/ e guardado no CI: copie,
// nunca edite os dois à mão. Espaçamento, raios e zIndex do Chakra já são a grade do M3.

// Iguais aos padrões do Chakra; declarados para haver um conjunto nomeado, não implícito.
export const breakpoints = {
  sm: "480px",
  md: "768px",
  lg: "1024px",
  xl: "1280px",
  "2xl": "1536px",
}

export const tokens = {
  colors: {
    // OKLCH no matiz 150, luminosidade em passos uniformes, croma no pico em 500, onde a cor
    // é decorativa e não carrega texto.
    pasture: {
      50: { value: "#EAF8EC" },
      100: { value: "#CAECCF" },
      200: { value: "#A6DCB0" },
      300: { value: "#82C991" },
      400: { value: "#61BA77" },
      500: { value: "#3BA059" },
      600: { value: "#238343" },
      700: { value: "#146430" },
      800: { value: "#104822" },
      900: { value: "#0C2D15" },
    },

    // Substitui o Zinc do Chakra (matiz 286, azul-violeta sob um acento verde). Mantém a
    // luminosidade do Zinc exata, então o contraste medido se preserva em 0,05.
    gray: {
      50: { value: "#F9FAF9" },
      100: { value: "#F2F5F3" },
      200: { value: "#E2E6E2" },
      300: { value: "#D1D6D2" },
      400: { value: "#9DA49E" },
      500: { value: "#6D756E" },
      600: { value: "#4E554F" },
      700: { value: "#3B423C" },
      800: { value: "#232924" },
      900: { value: "#151A16" },
      950: { value: "#0F120F" },
    },
    warning: {
      50: { value: "#FFFBEA" },
      100: { value: "#FFF3C4" },
      200: { value: "#FCE588" },
      300: { value: "#FADB5F" },
      400: { value: "#F7C948" },
      500: { value: "#F0B429" },
      600: { value: "#DE911D" },
      700: { value: "#CB6E17" },
      800: { value: "#B44D12" },
      900: { value: "#8D2B0B" },
    },
    danger: {
      50: { value: "#FEF2F2" },
      100: { value: "#FEE2E2" },
      200: { value: "#FECACA" },
      300: { value: "#FCA5A5" },
      400: { value: "#F87171" },
      500: { value: "#EF4444" },
      600: { value: "#DC2626" },
      700: { value: "#B91C1C" },
      800: { value: "#991B1B" },
      900: { value: "#7F1D1D" },
    },
  },

  fonts: {
    body: { value: "'Inter Variable', system-ui, -apple-system, sans-serif" },
    heading: { value: "'Inter Variable', system-ui, -apple-system, sans-serif" },
  },

  // Entre as centenas redondas do Chakra. Só renderizam numa fonte variável, por isso o
  // pacote fontsource tem de ser o build Variable.
  fontWeights: {
    label: { value: "550" },
    section: { value: "650" },
    metric: { value: "620" },
  },

  spacing: {
    // Elemento fixo ou absoluto ignora o padding dos ancestrais, então o que fica preso a
    // uma borda da tela reserva o próprio inset.
    safeTop: { value: "env(safe-area-inset-top)" },
    safeBottom: { value: "env(safe-area-inset-bottom)" },
    safeLeft: { value: "env(safe-area-inset-left)" },
    safeRight: { value: "env(safe-area-inset-right)" },

    gutter: { value: "1rem" },
    stack: { value: "1.5rem" },
    section: { value: "2rem" },
  },

  sizes: {
    icon: {
      xs: { value: "1rem" },
      sm: { value: "1.25rem" },
      md: { value: "1.5rem" },
      lg: { value: "2rem" },
      xl: { value: "2.5rem" },
    },
    // Piso de tamanho de alvo do WCAG 2.2, nomeado para não ser reescrito à mão.
    touch: { value: "44px" },
  },

  // Nomeados por papel para não colidirem com a escala do Chakra, que 32 call sites ainda
  // resolvem. 14px não é padrão de framework, de propósito.
  radii: {
    control: { value: "8px" },
    surface: { value: "14px" },
    // Formas de indicador do M3 (16dp barra/rail, 28dp drawer), nomeadas para a guarda de
    // tokens não lê-las como raios em px crus.
    indicator: { value: "16px" },
    indicatorLarge: { value: "28px" },
    // Canto do bottom sheet do M3 (28dp), separado do indicador de navegação para os dois
    // poderem divergir.
    sheet: { value: "28px" },
    // Canto do FAB do M3 (16dp), token próprio porque um FAB não é indicador.
    fab: { value: "16px" },
    // Canto do banner flutuante. Mais redondo que `surface` de propósito: um toast é uma
    // cápsula solta, não um painel encaixado.
    toast: { value: "22px" },
  },

  // Para transições de hover, foco e cor que devem ficar em CSS. O que é espacial usa as
  // springs de ./springs.ts.
  // O Chakra deixa a seta nestes quatro; aqui tudo que se clica mostra a mão.
  cursor: {
    option: { value: "pointer" },
    menuitem: { value: "pointer" },
    checkbox: { value: "pointer" },
    radio: { value: "pointer" },
  },
  durations: {
    quick: { value: "150ms" },
    standard: { value: "250ms" },
    expressive: { value: "400ms" },
  },

  easings: {
    m3Standard: { value: "cubic-bezier(0.2, 0, 0, 1)" },
    m3StandardAccelerate: { value: "cubic-bezier(0.3, 0, 1, 1)" },
    m3StandardDecelerate: { value: "cubic-bezier(0, 0, 0, 1)" },
    m3Emphasized: { value: "cubic-bezier(0.2, 0, 0, 1)" },
    m3EmphasizedAccelerate: { value: "cubic-bezier(0.3, 0, 0.8, 0.15)" },
    m3EmphasizedDecelerate: { value: "cubic-bezier(0.05, 0.7, 0.1, 1)" },
  },
}

// Sete papéis no lugar dos quinze do M3: aqueles são ajustados para Roboto e ficam finos
// em Inter. Quatro numa tela é o teto antes de a hierarquia falhar.
export const textStyles = {
  pageTitle: {
    value: { fontSize: "1.875rem", lineHeight: "2.25rem", fontWeight: "700", letterSpacing: "-0.02em" },
  },
  sectionTitle: {
    value: { fontSize: "1.3125rem", lineHeight: "1.75rem", fontWeight: "section", letterSpacing: "-0.01em" },
  },
  cardTitle: {
    value: { fontSize: "1.0625rem", lineHeight: "1.5rem", fontWeight: "600", letterSpacing: "-0.005em" },
  },
  body: {
    value: { fontSize: "0.9375rem", lineHeight: "1.375rem", fontWeight: "400", letterSpacing: "0em" },
  },
  bodySm: {
    value: { fontSize: "0.8125rem", lineHeight: "1.125rem", fontWeight: "400", letterSpacing: "0.005em" },
  },
  label: {
    value: { fontSize: "0.75rem", lineHeight: "1rem", fontWeight: "label", letterSpacing: "0.02em" },
  },
  // O único papel que faz trabalho de produto: o número calculado é o produto, e este é o
  // único estilo que pode ser grande dentro de uma superfície de resultado.
  metric: {
    value: {
      fontSize: "1.375rem",
      lineHeight: "1.75rem",
      fontWeight: "metric",
      letterSpacing: "-0.01em",
      fontVariantNumeric: "tabular-nums",
    },
  },
}
