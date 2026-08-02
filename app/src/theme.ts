import { createSystem, defaultConfig, defineConfig } from "@chakra-ui/react"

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
  },
  theme: {
    tokens: {
      colors: {
        pasture: {
          50: { value: "#E8F6EC" },
          100: { value: "#C6E8D0" },
          200: { value: "#A3DABB" },
          300: { value: "#80CC9F" },
          400: { value: "#5EBD83" },
          500: { value: "#3CAF68" },
          600: { value: "#2F934F" },
          700: { value: "#236C38" },
          800: { value: "#174421" },
          900: { value: "#0C1D0C" },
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
    },
    semanticTokens: {
      colors: {
        bg: { value: { _light: "{colors.white}", _dark: "{colors.gray.900}" } },
        surface: { value: { _light: "{colors.white}", _dark: "{colors.gray.800}" } },
        text: { value: { _light: "{colors.gray.800}", _dark: "{colors.gray.100}" } },
        muted: { value: { _light: "{colors.gray.500}", _dark: "{colors.gray.400}" } },
        border: { value: { _light: "{colors.gray.200}", _dark: "{colors.gray.700}" } },
        primary: { value: { _light: "{colors.pasture.600}", _dark: "{colors.pasture.400}" } },
        primaryHover: { value: { _light: "{colors.pasture.700}", _dark: "{colors.pasture.300}" } },
        danger: { value: { _light: "{colors.danger.600}", _dark: "{colors.danger.400}" } },
        dangerHover: { value: { _light: "{colors.danger.700}", _dark: "{colors.danger.300}" } },
      },
    },
    slotRecipes: {
      drawer: {
        slots: ["backdrop", "positioner", "content", "header", "body", "footer", "closeTrigger"],
        base: {
          backdrop: {
            bg: "blackAlpha.700",
            backdropFilter: "blur(4px)",
          },
          positioner: {
            zIndex: "modal",
          },
          content: {
            bg: "bg",
            color: "text",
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
            boxShadow: "md",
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
            bg: "blackAlpha.700",
            backdropFilter: "blur(4px)",
          },
          positioner: {
            zIndex: "modal",
            display: "flex",
            alignItems: { base: "flex-start", sm: "center" },
            justifyContent: "center",
            pt: { base: "10vh", sm: "20vh" },
            pb: { base: 4, sm: 0 },
            px: { base: 4, sm: 6 },
            overflowY: "auto",
          },
          content: {
            bg: "surface",
            color: "text",
            borderRadius: "xl",
            boxShadow: "2xl",
            maxW: { base: "calc(100vw - 2rem)", sm: "md", md: "lg" },
            // The positioner above adds a 10vh/20vh top padding, so maxH must
            // leave room for it (plus the 4-unit margin below) or a dialog tall
            // enough to hit the cap pushes its own footer off screen.
            maxH: { base: "calc(80vh - 2rem)", sm: "76vh" },
            m: { base: 0, sm: 4 },
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
          },
          header: {
            fontWeight: "semibold",
            fontSize: { base: "lg", md: "xl" },
            px: { base: 4, md: 6 },
            py: { base: 4, md: 4 },
            borderBottomWidth: "1px",
            borderColor: "border",
          },
          body: {
            color: "text",
            px: { base: 4, md: 6 },
            py: { base: 4, md: 5 },
            fontSize: { base: "sm", md: "md" },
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
      },
      tooltip: {
        slots: ["content", "arrow", "arrowTip"],
        base: {
          content: {
            bg: "surface",
            color: "text",
            borderWidth: "1px",
            borderColor: "border",
            borderRadius: "md",
            boxShadow: "md",
            px: "3",
            py: "2",
            fontSize: "sm",
            fontWeight: "medium",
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
            borderRadius: "md",
            boxShadow: "md",
            px: "3",
            py: "2",
            fontSize: "sm",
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
            bg: { _light: "whiteAlpha.800", _dark: "blackAlpha.600" },
            backdropFilter: "blur(20px) saturate(180%)",
            color: "text",
            borderWidth: "1px",
            borderColor: { _light: "whiteAlpha.400", _dark: "whiteAlpha.100" },
            borderRadius: "2xl",
            boxShadow: {
              _light: "0 10px 40px -10px rgba(0,0,0,0.25), 0 2px 8px rgba(0,0,0,0.08)",
              _dark: "0 10px 40px -10px rgba(0,0,0,0.6)",
            },
            px: "4",
            py: "3.5",
          },
          title: {
            fontWeight: "semibold",
            fontSize: "sm",
          },
          description: {
            fontSize: "sm",
            color: "colorPalette.contrast",
          },
        },
      },
    },
  },
})

export const system = createSystem(defaultConfig, config)
