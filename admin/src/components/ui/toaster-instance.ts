"use client"

// Split out of toaster.tsx for the same Fast Refresh reason as use-color-mode.
// Call sites that only publish toasts no longer pull in Portal and Toast.
import { createToaster } from "@chakra-ui/react"

// At the top a toast covered the header actions; the bar and FAB exist only below
// some breakpoints, so <Toaster /> sets the offset per breakpoint.
export const TOAST_BOTTOM_VAR = "--toast-bottom"

export const toaster = createToaster({
  placement: "bottom",
  offsets: { top: "1rem", left: "1rem", right: "1rem", bottom: `var(${TOAST_BOTTOM_VAR}, 1rem)` },
  pauseOnPageIdle: true,
})
