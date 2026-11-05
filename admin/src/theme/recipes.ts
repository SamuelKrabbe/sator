// Por app e de propósito fora da guarda byte a byte: o admin precisa de uma tabela compacta, o
// app de um bottom sheet.

// gray.100 a 70%, tingido porque vidro branco some sobre página branca. Literal: `gray.100/70`
// não resolve dentro de uma recipe e pinta transparente em silêncio.
const TOAST_MATERIAL_LIGHT = "rgba(242, 245, 243, 0.7)";

// A borda de um input carrega significado (semantic.ts: 3:1), o que o role decorativo `border` não faz.
// Campo outlined do M3: outline em repouso, onSurface no hover, primary no foco (anéis cinza dão 2.6:1).
const OUTLINED_EDGE = {
  borderColor: "outline",
  "--focus-color": "colors.primary",
  _hover: { borderColor: "text", _invalid: { borderColor: "var(--error-color)" } },
}

const UNCHECKED_EDGE = {
  borderColor: "outline",
  "label:hover &:not([data-state=checked], [data-state=indeterminate])": { borderColor: "text" },
}

export const recipes = {
  input: {
    variants: {
      variant: { outline: OUTLINED_EDGE },
      // Abaixo de md o ponteiro é um dedo: o alvo de 48px do M3, como density.ts dá aos botões.
      size: { md: { "--input-height": { base: "sizes.12", md: "sizes.10" } } },
    },
  },
  textarea: { variants: { variant: { outline: OUTLINED_EDGE } } },
}

export const slotRecipes = {
  drawer: {
    slots: ["backdrop", "positioner", "content", "header", "body", "footer", "closeTrigger"],
    base: {
      backdrop: {
        // Overscan: num device pixel ratio fracionário a linha de cima arredondava para fora do
        // backdrop e mostrava o cabeçalho sem escurecer, como um fio.
        inset: "-2px",
        bg: "blackAlpha.700",
      },
      // Sem zIndex aqui: o zag copia o z-index do content para o backdrop, então fixar o positioner
      // mais baixo põe o backdrop sobre o próprio conteúdo do drawer.
      content: {
        bg: "bg",
        color: "text",
        boxShadow: "drawer",
      },
    },
    // Só deslizar, como fazem os sheets do M3: o fade (e o antigo blur do backdrop) criava uma
    // superfície cuja primeira pintura após abrir travava a GPU de um Poco X6 ~115ms no meio do slide.
    variants: {
      placement: {
        start: {
          content: {
            _open: { animationName: { base: "slide-from-left-full", _rtl: "slide-from-right-full" } },
            _closed: { animationName: { base: "slide-to-left-full", _rtl: "slide-to-right-full" } },
          },
        },
        end: {
          content: {
            _open: { animationName: { base: "slide-from-right-full", _rtl: "slide-from-left-full" } },
            _closed: { animationName: { base: "slide-to-right-full", _rtl: "slide-to-left-full" } },
          },
        },
        top: {
          content: {
            _open: { animationName: "slide-from-top-full" },
            _closed: { animationName: "slide-to-top-full" },
          },
        },
        bottom: {
          content: {
            _open: { animationName: "slide-from-bottom-full" },
            _closed: { animationName: "slide-to-bottom-full" },
          },
        },
      },
    },
  },
  select: {
    slots: ["content", "item", "trigger"],
    variants: {
      variant: {
        outline: { trigger: { ...OUTLINED_EDGE, _expanded: { borderColor: "primary" } } },
      },
    },
    base: {
      trigger: {
        bg: "surface",
        color: "text",
      },
      content: {
        bg: "surface",
        color: "text",
        borderColor: "border",
        boxShadow: "popover",
      },
      item: {
        color: "text",
        _hover: {
          bg: { _light: "pasture.50", _dark: "pasture.900" },
        },
        _highlighted: {
          bg: { _light: "pasture.100", _dark: "pasture.800" },
        },
      },
    },
  },
  combobox: {
    slots: ["input"],
    variants: { variant: { outline: { input: OUTLINED_EDGE } } },
  },
  // Checkbox desmarcado do M3: borda outline, que a regra de marcado de cada variante ainda vence.
  checkbox: {
    slots: ["control"],
    variants: {
      variant: {
        solid: { control: UNCHECKED_EDGE },
        outline: { control: UNCHECKED_EDGE },
      },
    },
  },
  dialog: {
    slots: ["backdrop", "positioner", "content", "header", "body", "footer", "closeTrigger"],
    base: {
      backdrop: {
        // Overscan: num device pixel ratio fracionário a linha de cima arredondava para fora do
        // backdrop e mostrava o cabeçalho sem escurecer, como um fio.
        inset: "-2px",
        bg: "blackAlpha.700",
      },
      // zIndex ausente de propósito, pelo mesmo motivo do drawer acima.
      positioner: {
        display: "flex",
        justifyContent: "center",
        // Centralizado quer dizer centralizado acima de sm: o pad de 20vh no topo se somava e
        // estacionava todo diálogo de desktop bem abaixo do meio da janela.
        pt: { base: "10vh", sm: 6 },
        pb: { base: 4, sm: 6 },
        px: { base: 4, sm: 6 },
        overflowY: "auto",
      },
      content: {
        bg: "surface",
        color: "text",
        borderRadius: "surface",
        boxShadow: "dialog",
        maxW: { base: "calc(100vw - 2rem)", sm: "md", md: "lg" },
        // maxH precisa deixar espaço para o padding de topo do positioner, senão um diálogo alto
        // empurra o próprio rodapé para fora da tela.
        maxH: { base: "calc(80vh - 2rem)", sm: "76vh" },
        m: { base: 0, sm: 4 },
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      },
      header: {
        // Os roles não são responsivos; isto pegava o passo do desktop.
        textStyle: "cardTitle",
        ps: { base: 4, md: 6 },
        // Abre espaço para o botão de fechar em posição absoluta, por baixo do qual um título longo passava.
        pe: 12,
        py: { base: 4, md: 4 },
        borderBottomWidth: "1px",
        borderColor: "border",
      },
      body: {
        color: "text",
        px: { base: 4, md: 6 },
        py: { base: 4, md: 5 },
        textStyle: "body",
        overflowY: "auto",
        flex: 1,
      },
      footer: {
        gap: { base: 2, md: 3 },
        px: { base: 4, md: 6 },
        py: { base: 3, md: 3 },
        borderTopWidth: "1px",
        borderColor: "border",
        display: "flex",
        justifyContent: "flex-end",
        flexWrap: "wrap",
      },
      // Abaixo de md um alvo de 48px (M3), rente ao canto para ficar dentro da linha do cabeçalho; o
      // padding final do cabeçalho é os mesmos 48px.
      closeTrigger: {
        top: { base: 1, md: 4 },
        right: { base: 0, md: 4 },
        h: { base: 12, md: 9 },
        minW: { base: 12, md: 9 },
      },
    },
    // Numa variante, não no base: a variante `top` padrão do Chakra punha flex-start por cima do
    // base e estacionava todo diálogo de desktop no topo da janela.
    variants: {
      placement: {
        center: { positioner: { alignItems: { base: "flex-start", sm: "center" } } },
      },
    },
    defaultVariants: { placement: "center" },
  },
  // Rádio do M3: um anel outline que vira primary com um ponto. O `solid` padrão do Chakra
  // preenche o disco com a paleta gray, quase branco num diálogo escuro.
  radioGroup: {
    slots: ["root", "label", "item", "itemText", "itemControl", "indicator", "itemAddon", "itemIndicator"],
    variants: {
      variant: {
        outline: {
          itemControl: {
            borderWidth: "2px",
            borderColor: "outline",
            _checked: { color: "primary", borderColor: "primary" },
            _focusVisible: { outlineColor: "primary" },
            "& .dot": { scale: "0.5" },
          },
        },
      },
    },
    defaultVariants: { variant: "outline" },
  },
  // Switch do M3: trilho com borda e polegar outline quando desligado. O trilho `bg.emphasized`
  // do Chakra é igual a um diálogo escuro e deixa um ponto branco solto.
  switch: {
    slots: ["root", "label", "indicator", "control", "thumb"],
    variants: {
      variant: {
        solid: {
          control: {
            bg: "surfaceContainer.highest",
            boxShadow: "inset 0 0 0 2px {colors.outline}",
            _checked: { bg: "primary", boxShadow: "none" },
          },
          thumb: {
            bg: "outline",
            boxShadow: "none",
            scale: "0.6",
            _checked: { bg: "onPrimary", scale: "0.8" },
          },
        },
      },
    },
  },
  tooltip: {
    slots: ["content", "arrow", "arrowTip"],
    base: {
      content: {
        bg: "surface",
        color: "text",
        borderWidth: "1px",
        borderColor: "border",
        borderRadius: "control",
        boxShadow: "popover",
        px: "3",
        py: "2",
        textStyle: "body",
      },
      arrow: {
        "--arrow-background": "colors.surface",
      },
      arrowTip: {
        borderColor: "border",
      },
    },
  },
  toast: {
    slots: ["root", "title", "description", "indicator", "closeTrigger", "actionTrigger"],
    base: {
      root: {
        bg: { _light: TOAST_MATERIAL_LIGHT, _dark: "blackAlpha.600" },
        backdropFilter: "blur(20px) saturate(180%)",
        color: "text",
        borderWidth: "1px",
        borderColor: { _light: "whiteAlpha.400", _dark: "whiteAlpha.100" },
        borderRadius: "toast",
        boxShadow: {
          _light: "0 10px 40px -10px rgba(0,0,0,0.25), 0 2px 8px rgba(0,0,0,0.08)",
          _dark: "0 10px 40px -10px rgba(0,0,0,0.6)",
        },
        px: "4",
        py: "4",
        gap: 3,
        alignItems: "center",
        // O Chakra preenche success/error/warning com cor sólida, que vencia o material acima. A
        // gravidade vai no glifo: um material só, como um banner do iOS.
        "&[data-type=success], &[data-type=error], &[data-type=warning], &[data-type=info]": {
          bg: { _light: TOAST_MATERIAL_LIGHT, _dark: "blackAlpha.600" },
          color: "text",
          "--toast-trigger-bg": "colors.surfaceContainer",
          "--toast-border-color": "colors.border",
        },
      },
      title: {
        // O título de um banner precisa pesar mais que a descrição, e um fontWeight solto perde para o
        // textStyle. cardTitle em vez de um oitavo role tipográfico.
        textStyle: "cardTitle",
      },
      description: {
        textStyle: "bodySm",
        color: "muted",
      },
      indicator: {
        alignSelf: "center",
        "[data-type=success] &": { color: "success" },
        "[data-type=error] &": { color: "danger" },
        "[data-type=warning] &": { color: "warning" },
        "[data-type=info] &": { color: "info" },
      },
      closeTrigger: {
        color: "muted",
        // O Chakra o prende no canto, sobre uma ação; um snackbar do M3 o põe em linha, depois.
        position: "static",
        flexShrink: 0,
        alignSelf: "center",
      },
    },
  },
}
