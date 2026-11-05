"use client"

// Separado de toaster.tsx pelo mesmo motivo de Fast Refresh do use-color-mode. Quem só publica
// toasts não puxa mais Portal e Toast.
import { createToaster } from "@chakra-ui/react"

/** No topo um toast cobria as ações do header; a barra e o FAB só existem abaixo de certos
    breakpoints, então o <Toaster /> define o offset por breakpoint. */
export const TOAST_BOTTOM_VAR = "--toast-bottom"

export const toaster = createToaster({
  placement: "bottom",
  offsets: { top: "1rem", left: "1rem", right: "1rem", bottom: `var(${TOAST_BOTTOM_VAR}, 1rem)` },
  pauseOnPageIdle: true,
})
