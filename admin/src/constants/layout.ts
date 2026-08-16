// The fixed bar is 80dp, so every scroll container underneath reserves this height
// by hand.
export const MOBILE_NAV_HEIGHT = "80px";

// A fixed element is unaffected by padding on its ancestors, so the bar owns
// its own bottom inset — anything clearing the bar has to clear the inset too.
export const MOBILE_NAV_TOTAL_HEIGHT = `calc(${MOBILE_NAV_HEIGHT} + env(safe-area-inset-bottom))`;
