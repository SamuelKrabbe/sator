// Primitive scales. Byte-identical across app/ and admin/ and guarded in CI —
// edit one copy and cp it across, never hand-edit both.
//
// Chakra's own spacing, radii, fontSizes and zIndex scales are deliberately
// not redeclared: M3's 4dp grid with 8dp rhythm is already Chakra's scale, so
// inheriting defaultConfig is the M3-correct choice rather than a shortcut.

// Equal to Chakra's defaults. Declared so later phases can point at a named
// set instead of an implicit one.
export const breakpoints = {
  sm: "480px",
  md: "768px",
  lg: "1024px",
  xl: "1280px",
  "2xl": "1536px",
}

export const tokens = {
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

  fonts: {
    body: { value: "'Inter Variable', system-ui, -apple-system, sans-serif" },
    heading: { value: "'Inter Variable', system-ui, -apple-system, sans-serif" },
  },

  // Between the round hundreds Chakra ships. Only renderable on a variable
  // face, which is why the fontsource package must be the Variable build.
  fontWeights: {
    label: { value: "550" },
    section: { value: "650" },
    metric: { value: "620" },
  },

  spacing: {
    // A fixed or absolutely positioned element is unaffected by ancestor
    // padding, so anything pinned to a screen edge reserves its own inset.
    safeTop: { value: "env(safe-area-inset-top)" },
    safeBottom: { value: "env(safe-area-inset-bottom)" },
    safeLeft: { value: "env(safe-area-inset-left)" },
    safeRight: { value: "env(safe-area-inset-right)" },

    // 8px-rhythm layout steps for P3-P5 to build against.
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
    // WCAG 2.2 target-size floor, the value P1 applied by hand to three
    // controls. Named so P5 stops respelling it.
    touch: { value: "44px" },
  },

  // Named by role, not by t-shirt size, so they cannot collide with Chakra's
  // scale — 32 call sites still resolve borderRadius="md" and must keep doing
  // so until P5 migrates them one at a time. 14px is deliberately not a
  // framework default.
  radii: {
    control: { value: "8px" },
    surface: { value: "14px" },
  },

  // For hover, focus and colour transitions that should stay CSS. Anything
  // spatial uses the springs in ./springs.ts instead.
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

// Sator's seven type roles. M3's fifteen-style scale was replaced rather than
// subset: its values are tuned for Roboto and its 400-weight display sizes read
// thin in Inter. A screen uses at most four of these — more is a hierarchy
// failure, not richness.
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
  // The one role doing product work: the calculated number is the product, and
  // this is the only style allowed to be large inside a result surface.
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
