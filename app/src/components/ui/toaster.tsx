"use client"

import {
    Toaster as ChakraToaster,
    Portal,
    Spinner,
    Stack,
    Toast,
} from "@chakra-ui/react"
import { NAV_BAR_TOTAL_HEIGHT } from "@/constants/layout"
import { TOAST_BOTTOM_VAR, toaster } from "./toaster-instance"

export const Toaster = () => {
    return (
        <Portal>
            <ChakraToaster
                toaster={toaster}
                insetInline={{ mdDown: "4" }}
                css={{
                    [TOAST_BOTTOM_VAR]: {
                        base: `calc(${NAV_BAR_TOTAL_HEIGHT} + {spacing.4})`,
                        md: "{spacing.4}",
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
