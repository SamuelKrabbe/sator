// M3's navigation bar is 80dp. The bar is position: fixed, so every element
// that would otherwise sit underneath it reserves this height by hand.
export const NAV_BAR_HEIGHT = "80px";

// A fixed element is unaffected by padding on its ancestors, so the bar owns
// its own bottom inset — anything clearing the bar has to clear the inset too.
export const NAV_BAR_TOTAL_HEIGHT = `calc(${NAV_BAR_HEIGHT} + env(safe-area-inset-bottom))`;

// M3 navigation rail and standard drawer widths. Both are in-flow, so unlike
// the bar these are the whole story — no inset arithmetic.
export const NAV_RAIL_WIDTH = "80px";
export const NAV_DRAWER_WIDTH = "360px";

// Shared by the Header that owns the height and the rail/drawer that stick below
// it, so the two cannot drift apart again.
export const HEADER_HEIGHT = { base: "60px", md: "72px" };

// The header reserves the top inset via padding, so anything sticking to its
// bottom edge has to account for that inset too, same as NAV_BAR_TOTAL_HEIGHT.
export const HEADER_TOTAL_HEIGHT_MD = `calc(${HEADER_HEIGHT.md} + env(safe-area-inset-top))`;

// Anything sticking below the header at every width, not just from md up.
export const HEADER_TOTAL_HEIGHT = {
  base: `calc(${HEADER_HEIGHT.base} + env(safe-area-inset-top))`,
  md: HEADER_TOTAL_HEIGHT_MD,
};
