import { createSystem, defaultConfig, defineConfig } from "@chakra-ui/react"

const config = defineConfig({
  globalCss: {
    "html, body": {
      margin: 0,
      padding: 0,
      backgroundColor: "var(--chakra-colors-white)",
      color: "var(--chakra-colors-gray-800)",
      fontFamily:
        "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
    },
    "*": {
      boxSizing: "border-box",
      colorScheme: "light",
    },
    "[data-part='badge']": {
      colorScheme: "light",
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
    },
    semanticTokens: {
      colors: {
        bg: { value: "{colors.white}" },
        surface: { value: "{colors.white}" },
        text: { value: "{colors.gray.800}" },
        muted: { value: "{colors.gray.500}" },
        border: { value: "{colors.gray.200}" },
        primary: { value: "{colors.pasture.600}" },
        primaryHover: { value: "{colors.pasture.700}" },
        danger: { value: "{colors.danger.600}" },
        dangerHover: { value: "{colors.danger.700}" },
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
              bg: "pasture.50",
            },
            _highlighted: {
              bg: "pasture.100",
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
            maxH: { base: "calc(80vh - 2rem)", sm: "90vh" },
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
    },
  },
})

export const system = createSystem(defaultConfig, config)
