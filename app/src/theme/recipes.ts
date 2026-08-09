// Per-app, deliberately NOT byte-identical with admin's copy and not CI-guarded:
// admin needs a compact DataTable variant and app needs a bottom sheet, neither
// of which has an equivalent in the other app.
//
// Moved verbatim from the former src/theme.ts. Retargeting these at the new
// semantic roles is P5's sweep, not this move.

export const slotRecipes = {
  drawer: {
    slots: ["backdrop", "positioner", "content", "header", "body", "footer", "closeTrigger"],
    base: {
      backdrop: {
        bg: "blackAlpha.700",
        backdropFilter: "blur(4px)",
      },
      // No zIndex here: Chakra's own value is calc(zIndex.popover + layer), and
      // on open zag copies the *content*'s computed z-index onto the backdrop's
      // --z-index. Pinning the positioner to the lower `modal` token leaves the
      // backdrop above it, so blur(4px) hits the drawer's own content.
      content: {
        bg: "bg",
        color: "text",
        boxShadow: "drawer",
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
        bg: "blackAlpha.700",
        backdropFilter: "blur(4px)",
      },
      // zIndex deliberately absent, same reason as the drawer above.
      positioner: {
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
        borderRadius: "surface",
        boxShadow: "dialog",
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
        borderRadius: "control",
        boxShadow: "popover",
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
        borderRadius: "surface",
        boxShadow: "popover",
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
        borderRadius: "surface",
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
}
