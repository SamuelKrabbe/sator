// M3 colour roles, working subset. Byte-identical across app/ and admin/ and
// guarded in CI — edit one copy and cp it across, never hand-edit both.
//
// Skipped from the full M3 role graph: tertiary (no second brand colour to
// seed it), inverseSurface, scrim, and generated tonal palettes (a ramp
// generated from the pasture seed is not guaranteed to match the shipped
// brand green).
//
// Every on* pairing below was measured against WCAG 2.2 AA. The plan that
// introduced this file carries the full ratio table.

export const semanticTokens = {
  colors: {
    bg: {
      DEFAULT: { value: { _light: "{colors.white}", _dark: "{colors.gray.900}" } },
    },
    surface: { value: { _light: "{colors.white}", _dark: "{colors.gray.800}" } },

    // Tonal elevation. Carries structural depth without shadows, which barely
    // register in dark mode.
    surfaceContainer: {
      lowest: { value: { _light: "{colors.white}", _dark: "{colors.black}" } },
      low: { value: { _light: "{colors.gray.50}", _dark: "{colors.gray.900}" } },
      DEFAULT: { value: { _light: "{colors.gray.100}", _dark: "{colors.gray.800}" } },
      high: { value: { _light: "{colors.gray.200}", _dark: "{colors.gray.700}" } },
      highest: { value: { _light: "{colors.gray.300}", _dark: "{colors.gray.600}" } },
    },

    // Uploaded logo artwork — partner or brand — is fixed dark ink that cannot
    // be recoloured, so dark mode needs a light plate and light mode needs none.
    logoPlate: { value: { _light: "transparent", _dark: "{colors.gray.200}" } },
    // Hairlines and text sitting on that plate, which is light in both modes.
    onLogoPlate: { value: { _light: "{colors.gray.200}", _dark: "{colors.gray.400}" } },

    text: { value: { _light: "{colors.gray.800}", _dark: "{colors.gray.100}" } },
    // gray.500 clears AA on bg but not on the tonal levels (3.81:1 on
    // surfaceContainer.high, 3.27:1 on .highest), and app/ is read outdoors.
    // Dark had the same defect one level down: gray.400 measures 3.01:1 on
    // surfaceContainer.highest, which passed only because the pair was checked
    // as `outline` (3:1 floor) and never as text. gray.300 measures 5.21:1.
    muted: { value: { _light: "{colors.gray.600}", _dark: "{colors.gray.300}" } },

    // Decorative dividers. Not required to clear 3:1.
    border: {
      DEFAULT: { value: { _light: "{colors.gray.200}", _dark: "{colors.gray.700}" } },
    },
    // Boundaries that carry meaning (input edges, unfilled controls) — these
    // do have to clear 3:1, which is why outline is darker than border.
    outline: { value: { _light: "{colors.gray.500}", _dark: "{colors.gray.400}" } },
    outlineVariant: { value: { _light: "{colors.gray.200}", _dark: "{colors.gray.700}" } },

    // Light primary is pasture.700, not .600: .600 measures 3.88:1 on white
    // and fails AA as text, which P1's color="primary" nav state relies on.
    primary: {
      DEFAULT: { value: { _light: "{colors.pasture.700}", _dark: "{colors.pasture.400}" } },
      hover: { value: { _light: "{colors.pasture.800}", _dark: "{colors.pasture.300}" } },
      active: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.200}" } },
    },
    onPrimary: { value: { _light: "{colors.white}", _dark: "{colors.pasture.900}" } },
    primaryContainer: { value: { _light: "{colors.pasture.100}", _dark: "{colors.pasture.800}" } },
    onPrimaryContainer: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.100}" } },

    // M3's navigation indicator role. Identical to primaryContainer on purpose:
    // the brand has one hue, and a distinct secondary would be an invented
    // brand colour — the same reason this file skips tertiary. Separate roles
    // so either can move alone.
    secondaryContainer: { value: { _light: "{colors.pasture.100}", _dark: "{colors.pasture.800}" } },
    onSecondaryContainer: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.100}" } },

    // Deliberately identical to primary: the brand colour is green, so success
    // and brand read the same. Kept as separate roles so either can move alone.
    success: {
      DEFAULT: { value: { _light: "{colors.pasture.700}", _dark: "{colors.pasture.400}" } },
      hover: { value: { _light: "{colors.pasture.800}", _dark: "{colors.pasture.300}" } },
      active: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.200}" } },
    },
    onSuccess: { value: { _light: "{colors.white}", _dark: "{colors.pasture.900}" } },
    successContainer: { value: { _light: "{colors.pasture.100}", _dark: "{colors.pasture.800}" } },
    onSuccessContainer: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.100}" } },

    danger: {
      DEFAULT: { value: { _light: "{colors.danger.600}", _dark: "{colors.danger.400}" } },
      hover: { value: { _light: "{colors.danger.700}", _dark: "{colors.danger.300}" } },
      active: { value: { _light: "{colors.danger.800}", _dark: "{colors.danger.200}" } },
    },
    onDanger: { value: { _light: "{colors.white}", _dark: "{colors.gray.900}" } },
    dangerContainer: { value: { _light: "{colors.danger.100}", _dark: "{colors.danger.800}" } },
    onDangerContainer: { value: { _light: "{colors.danger.900}", _dark: "{colors.danger.100}" } },

    // A fill role, not a text role: only .800 and .900 clear 4.5:1 on white,
    // and both read rust rather than yellow. Warning-coloured *text* goes on
    // warningContainer via onWarningContainer.
    warning: {
      DEFAULT: { value: { _light: "{colors.warning.500}", _dark: "{colors.warning.400}" } },
      hover: { value: { _light: "{colors.warning.600}", _dark: "{colors.warning.300}" } },
      active: { value: { _light: "{colors.warning.700}", _dark: "{colors.warning.200}" } },
    },
    onWarning: { value: { _light: "{colors.black}", _dark: "{colors.black}" } },
    warningContainer: { value: { _light: "{colors.warning.100}", _dark: "{colors.warning.800}" } },
    onWarningContainer: { value: { _light: "{colors.warning.900}", _dark: "{colors.warning.100}" } },

    info: {
      DEFAULT: { value: { _light: "{colors.blue.600}", _dark: "{colors.blue.400}" } },
      hover: { value: { _light: "{colors.blue.700}", _dark: "{colors.blue.300}" } },
      active: { value: { _light: "{colors.blue.800}", _dark: "{colors.blue.200}" } },
    },
    onInfo: { value: { _light: "{colors.white}", _dark: "{colors.gray.900}" } },
    infoContainer: { value: { _light: "{colors.blue.100}", _dark: "{colors.blue.800}" } },
    onInfoContainer: { value: { _light: "{colors.blue.900}", _dark: "{colors.blue.100}" } },

    // Flat aliases kept pointing at the same ramp steps as the nested tokens
    // above, so P1's call sites need no edit. P5 migrates them to full paths.
    primaryHover: { value: { _light: "{colors.pasture.800}", _dark: "{colors.pasture.300}" } },
    dangerHover: { value: { _light: "{colors.danger.700}", _dark: "{colors.danger.300}" } },
  },

  // Named by role, not by number. Reserved for genuinely floating surfaces —
  // cards use tonal elevation (surfaceContainer plus a hairline), never a
  // shadow, and overlays use translucency plus backdrop blur.
  shadows: {
    popover: {
      value: {
        _light: "0 4px 6px -2px rgba(0,0,0,0.05), 0 10px 15px -3px rgba(0,0,0,0.10)",
        _dark: "0 10px 15px -3px rgba(0,0,0,0.50)",
      },
    },
    dialog: {
      value: {
        _light: "0 10px 15px -3px rgba(0,0,0,0.10), 0 25px 50px -12px rgba(0,0,0,0.25)",
        _dark: "0 25px 50px -12px rgba(0,0,0,0.60)",
      },
    },
    drawer: {
      value: {
        _light: "0 20px 25px -5px rgba(0,0,0,0.10), 0 8px 10px -6px rgba(0,0,0,0.10)",
        _dark: "0 20px 25px -5px rgba(0,0,0,0.55)",
      },
    },
  },
}
