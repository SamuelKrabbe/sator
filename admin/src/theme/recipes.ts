// Per-app and deliberately outside the byte-identical guard: admin needs a compact
// table, app needs a bottom sheet.

// gray.100 at 70%, tinted because white glass vanishes over a white page. A literal:
// `gray.100/70` does not resolve inside a recipe, and silently paints it transparent.
const TOAST_MATERIAL_LIGHT = "rgba(242, 245, 243, 0.7)";

// An input's edge carries meaning (semantic.ts: 3:1), which the decorative `border` role does not.
// M3 outlined field: outline at rest, onSurface on hover, primary on focus (gray rings 2.6:1).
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
      // Below md the pointer is a finger: M3's 48px target, as density.ts gives the buttons.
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
        // Overscanned: at a fractional device pixel ratio the top row rounded
        // outside the backdrop and showed the header undimmed as a hairline.
        inset: "-2px",
        bg: "blackAlpha.700",
      },
      // No zIndex here: zag copies content's z-index onto the backdrop, so pinning the
      // positioner lower puts the backdrop on top of the drawer's own content.
      content: {
        bg: "bg",
        color: "text",
        boxShadow: "drawer",
      },
    },
    // Slide only, as M3 sheets do: the fade (and the old backdrop blur) made a render
    // surface whose first draw after launch stalled a Poco X6's GPU ~115ms mid-slide.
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
  // M3 unselected checkbox: an outline edge, which the checked rule of each variant still beats.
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
        // Overscanned: at a fractional device pixel ratio the top row rounded
        // outside the backdrop and showed the header undimmed as a hairline.
        inset: "-2px",
        bg: "blackAlpha.700",
      },
      // zIndex deliberately absent, same reason as the drawer above.
      positioner: {
        display: "flex",
        justifyContent: "center",
        // Centred means centred above sm: the 20vh top pad stacked on top of it and
        // parked every desktop dialog well below the middle of the window.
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
        // maxH must leave room for the positioner's top padding, or a tall dialog pushes
        // its own footer off screen.
        maxH: { base: "calc(80vh - 2rem)", sm: "76vh" },
        m: { base: 0, sm: 4 },
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      },
      header: {
        // The roles are not responsive; this took the desktop step.
        textStyle: "cardTitle",
        ps: { base: 4, md: 6 },
        // Clears the absolutely placed close button, which a long title ran under.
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
      // Below md a 48px target (M3), flush to the corner so it stays inside the header row;
      // the header's end padding is the same 48px.
      closeTrigger: {
        top: { base: 1, md: 4 },
        right: { base: 0, md: 4 },
        h: { base: 12, md: 9 },
        minW: { base: 12, md: 9 },
      },
    },
    // In a variant, not the base: Chakra's default `top` variant set flex-start over the
    // base and parked every desktop dialog at the top of the window.
    variants: {
      placement: {
        center: { positioner: { alignItems: { base: "flex-start", sm: "center" } } },
      },
    },
    defaultVariants: { placement: "center" },
  },
  // M3 radio: an outline ring that turns primary with a dot. Chakra's default
  // `solid` fills the disc from the gray palette, near-white on a dark dialog.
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
  // M3 switch: an outlined track with an outline thumb when off. Chakra's `bg.emphasized`
  // track matches a dark dialog, leaving a lone white dot.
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
        // Chakra fills success/error/warning with a solid colour, which beat the material
        // above. Severity rides the glyph instead: one material, like an iOS banner.
        "&[data-type=success], &[data-type=error], &[data-type=warning], &[data-type=info]": {
          bg: { _light: TOAST_MATERIAL_LIGHT, _dark: "blackAlpha.600" },
          color: "text",
          "--toast-trigger-bg": "colors.surfaceContainer",
          "--toast-border-color": "colors.border",
        },
      },
      title: {
        // A banner title has to outweigh its description, and a bare fontWeight
        // loses to textStyle. cardTitle rather than an eighth type role.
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
        // Chakra pins it to the corner, over an action; an M3 snackbar puts it inline after.
        position: "static",
        flexShrink: 0,
        alignSelf: "center",
      },
    },
  },
}
