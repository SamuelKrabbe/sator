"use client"

// Split out of toaster.tsx for the same Fast Refresh reason as use-color-mode.
// Call sites that only publish toasts no longer pull in Portal and Toast.
import { createToaster } from "@chakra-ui/react"

export const toaster = createToaster({
  placement: "top",
  pauseOnPageIdle: true,
})
