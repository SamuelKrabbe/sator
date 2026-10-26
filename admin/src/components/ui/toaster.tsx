"use client"

import {
  Toaster as ChakraToaster,
  Portal,
  Spinner,
  Stack,
  Toast,
} from "@chakra-ui/react"
import { FAB_SIZE, MOBILE_NAV_TOTAL_HEIGHT } from "@/constants/layout"
import { TOAST_BOTTOM_VAR, toaster } from "./toaster-instance"

export const Toaster = () => {
  return (
    <Portal>
      <ChakraToaster
        toaster={toaster}
        insetInline={{ mdDown: "4" }}
        css={{
          [TOAST_BOTTOM_VAR]: {
            base: `calc(${MOBILE_NAV_TOTAL_HEIGHT} + {spacing.4})`,
            lg: "{spacing.4}",
          },
          // M3 stacks a snackbar above the FAB rather than over it.
          "body:has([data-create-fab]) &": {
            [TOAST_BOTTOM_VAR]: {
              base: `calc(${MOBILE_NAV_TOTAL_HEIGHT} + ${FAB_SIZE} + {spacing.8})`,
              md: `calc(${MOBILE_NAV_TOTAL_HEIGHT} + {spacing.4})`,
              lg: "{spacing.4}",
            },
          },
        }}
      >
        {(toast) => (
          <Toast.Root width={{ md: "sm" }}>
            {toast.type === "loading" ? (
              <Spinner size="sm" color="primary" />
            ) : (
              <Toast.Indicator />
            )}
            <Stack gap="1" flex="1" maxWidth="100%">
              {toast.title && <Toast.Title>{toast.title}</Toast.Title>}
              {toast.description && (
                <Toast.Description>{toast.description}</Toast.Description>
              )}
            </Stack>
            {toast.action && (
              <Toast.ActionTrigger>{toast.action.label}</Toast.ActionTrigger>
            )}
            {toast.closable && <Toast.CloseTrigger />}
          </Toast.Root>
        )}
      </ChakraToaster>
    </Portal>
  )
}
