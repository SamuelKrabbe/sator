import { createSystem, defaultConfig, defineConfig } from "@chakra-ui/react"

const config = defineConfig({
  globalCss: {
    "html, body": {
      margin: 0,
      padding: 0,
      backgroundColor: "var(--chakra-colors-white)",
      color: "var(--chakra-colors-gray-800)",
      colorScheme: "light",
      fontFamily:
        "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
    },

    "*": {
      boxSizing: "border-box",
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
      },
    },

    slotRecipes: {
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
    },
  },
})

export const system = createSystem(defaultConfig, config)
