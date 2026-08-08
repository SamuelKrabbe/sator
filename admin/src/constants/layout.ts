// M3's navigation bar is 80dp, same as app/'s. The bar is position: fixed, so
// every scroll container that would otherwise sit underneath it has to reserve
// this height by hand.
export const MOBILE_NAV_HEIGHT = "80px";

// A fixed element is unaffected by padding on its ancestors, so the bar owns
// its own bottom inset — anything clearing the bar has to clear the inset too.
export const MOBILE_NAV_TOTAL_HEIGHT = `calc(${MOBILE_NAV_HEIGHT} + env(safe-area-inset-bottom))`;
