"use client"

// Separado de toaster.tsx pelo mesmo motivo de Fast Refresh de use-color-mode, e
// para quem só publica toasts não puxar Portal e Toast.
import { createToaster } from "@chakra-ui/react"

// No topo um toast cobria Histórico e Conta; a barra só existe abaixo de md, então
// <Toaster /> define o offset por breakpoint.
export const TOAST_BOTTOM_VAR = "--toast-bottom"

export const toaster = createToaster({
  placement: "bottom",
  offsets: { top: "1rem", left: "1rem", right: "1rem", bottom: `var(${TOAST_BOTTOM_VAR}, 1rem)` },
  pauseOnPageIdle: true,
})
