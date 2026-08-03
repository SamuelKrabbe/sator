// The bottom navigation bar is position: fixed, so every element that would
// otherwise sit underneath it has to reserve its height by hand. This was
// previously spelled 60px, 70px and 76px across three files that disagreed
// with each other.
export const MOBILE_NAV_HEIGHT = "60px";

// A fixed element is unaffected by padding on its ancestors, so the bar owns
// its own bottom inset — anything clearing the bar has to clear the inset too.
export const MOBILE_NAV_TOTAL_HEIGHT = `calc(${MOBILE_NAV_HEIGHT} + env(safe-area-inset-bottom))`;

// Header height at base and md+ breakpoints. Shared by Header (which owns
// the height) and DesktopNav (which has to sit sticky right below it) so the
// two can't drift apart again.
export const HEADER_HEIGHT = { base: "60px", md: "72px" };

// The header reserves the top inset via padding, so anything sticking to its
// bottom edge has to account for that inset too, same as MOBILE_NAV_TOTAL_HEIGHT.
export const HEADER_TOTAL_HEIGHT_MD = `calc(${HEADER_HEIGHT.md} + env(safe-area-inset-top))`;
