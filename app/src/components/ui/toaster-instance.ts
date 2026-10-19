"use client"

// Split out of toaster.tsx for the same Fast Refresh reason as use-color-mode.
// Call sites that only publish toasts no longer pull in Portal and Toast.
import { createToaster } from "@chakra-ui/react"

// M3 snackbars sit at the bottom, above the navigation bar. The bar is only there below md, so
// the offset is a variable that <Toaster /> sets per breakpoint. At the top a toast covered the
// History and Account buttons for its whole duration.
export const TOAST_BOTTOM_VAR = "--toast-bottom"

export const toaster = createToaster({
  placement: "bottom",
  offsets: { top: "1rem", left: "1rem", right: "1rem", bottom: `var(${TOAST_BOTTOM_VAR}, 1rem)` },
  pauseOnPageIdle: true,
})
