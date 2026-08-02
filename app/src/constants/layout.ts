// The bottom navigation bar is position: fixed, so every element that would
// otherwise sit underneath it has to reserve its height by hand. This was
// previously spelled 60px, 70px and 76px across three files that disagreed
// with each other.
export const MOBILE_NAV_HEIGHT = "60px";

// A fixed element is unaffected by padding on its ancestors, so the bar owns
// its own bottom inset — anything clearing the bar has to clear the inset too.
export const MOBILE_NAV_TOTAL_HEIGHT = `calc(${MOBILE_NAV_HEIGHT} + env(safe-area-inset-bottom))`;
