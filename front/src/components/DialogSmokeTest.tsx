import { Dialog, Button, Portal } from "@chakra-ui/react"
import { useState } from "react"

export default function DialogSmokeTest() {
    const [open, setOpen] = useState(false)

    return (
        <>
            <Button onClick={() => setOpen(true)}>
                Abrir dialog
            </Button>

            <Dialog.Root open={open} onOpenChange={(e) => setOpen(e.open)}>
                <Portal>
                    <Dialog.Backdrop />
                    <Dialog.Positioner
                        style={{
                            zIndex: 99999,
                            position: "fixed",
                        }}
                    >
                        <Dialog.Content
                            style={{
                                background: "white",
                                opacity: 1,
                                outline: "5px solid red",
                            }}
                        >
                            <Dialog.Header>TESTE</Dialog.Header>
                            <Dialog.Body>
                                Se você está vendo isso, o Dialog funciona.
                            </Dialog.Body>
                        </Dialog.Content>
                    </Dialog.Positioner>
                </Portal>
            </Dialog.Root>
        </>
    )
}
