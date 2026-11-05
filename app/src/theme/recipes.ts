// Por app e fora da guarda byte a byte de propósito: o admin precisa de tabela compacta,
// o app de bottom sheet.

// gray.100 a 70%, tingido porque vidro branco some sobre página branca. Literal:
// `gray.100/70` não resolve dentro de uma recipe e pinta transparente em silêncio.
const TOAST_MATERIAL_LIGHT = "rgba(242, 245, 243, 0.7)";

export const slotRecipes = {
  drawer: {
    slots: ["backdrop", "positioner", "content", "header", "body", "footer", "closeTrigger"],
    base: {
      backdrop: {
        // Com sobra: num device pixel ratio fracionário a linha de cima arredondava para fora
        // do backdrop e mostrava o cabeçalho sem escurecer, como um hairline.
        inset: "-2px",
        bg: "blackAlpha.700",
      },
      // Sem zIndex aqui: o zag copia o z-index do content para o backdrop, então um positioner
      // mais baixo põe o backdrop sobre o próprio conteúdo do drawer.
      content: {
        bg: "bg",
        color: "text",
        boxShadow: "drawer",
      },
    },
    // Só deslize, como nos sheets do M3: o fade (e o antigo blur do backdrop) criava uma
    // superfície cujo primeiro desenho após o launch travava a GPU de um Poco X6 ~115ms.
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
  dialog: {
    slots: ["backdrop", "positioner", "content", "header", "body", "footer", "closeTrigger"],
    base: {
      backdrop: {
        // Com sobra: num device pixel ratio fracionário a linha de cima arredondava para fora
        // do backdrop e mostrava o cabeçalho sem escurecer, como um hairline.
        inset: "-2px",
        bg: "blackAlpha.700",
      },
      // Sem zIndex de propósito, pelo mesmo motivo do drawer acima.
      positioner: {
        display: "flex",
        justifyContent: "center",
        // Centralizado é centralizado acima de sm: o padding de 20vh no topo somava e
        // deixava todo diálogo de desktop bem abaixo do meio da janela.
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
        // O maxH tem de deixar espaço para o padding de cima do positioner, senão um diálogo
        // alto empurra o próprio footer para fora da tela.
        maxH: { base: "calc(80vh - 2rem)", sm: "76vh" },
        m: { base: 0, sm: 4 },
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      },
      header: {
        // Os papéis não são responsivos; isto pegava o passo do desktop.
        textStyle: "cardTitle",
        ps: { base: 4, md: 6 },
        // Libera o botão de fechar em posição absoluta, sob o qual um título longo passava.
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
      closeTrigger: {
        top: { base: 3, md: 4 },
        right: { base: 3, md: 4 },
      },
    },
    // Numa variante, não na base: a variante `top` padrão do Chakra punha flex-start por
    // cima da base e deixava todo diálogo de desktop no topo da janela.
    variants: {
      placement: {
        center: { positioner: { alignItems: { base: "flex-start", sm: "center" } } },
      },
    },
    defaultVariants: { placement: "center" },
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
  popover: {
    slots: ["content", "arrow", "arrowTip"],
    base: {
      content: {
        bg: "surface",
        color: "text",
        borderWidth: "1px",
        borderColor: "border",
        borderRadius: "surface",
        boxShadow: "popover",
        px: "3",
        py: "2",
        textStyle: "bodySm",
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
        // O Chakra preenche success/error/warning com cor sólida, que vencia o material acima.
        // A severidade fica no glifo: um material só, como um banner do iOS.
        "&[data-type=success], &[data-type=error], &[data-type=warning], &[data-type=info]": {
          bg: { _light: TOAST_MATERIAL_LIGHT, _dark: "blackAlpha.600" },
          color: "text",
          "--toast-trigger-bg": "colors.surfaceContainer",
          "--toast-border-color": "colors.border",
        },
      },
      title: {
        // O título de um banner tem de pesar mais que a descrição, e um fontWeight solto perde
        // para o textStyle. cardTitle em vez de um oitavo papel tipográfico.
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
