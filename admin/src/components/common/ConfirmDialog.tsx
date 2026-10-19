import { Button, CloseButton, Dialog, Stack, Text, Portal } from "@chakra-ui/react";
import { useLanguage } from "@/i18n";

interface ConfirmDialogProps {
    open: boolean;
    title: string;
    /** What the action does, in the user's words. Skipped when the title says it all. */
    description?: string;
    /** A second line for the part that cannot be undone. */
    detail?: string;
    confirmLabel: string;
    tone?: "danger" | "warning";
    isLoading?: boolean;
    onConfirm: () => void;
    onClose: () => void;
}

// Confirming in place swapped an icon for "Confirmar" in a five-button row, cramping
// it and never saying what it would do; this is the account surface's dialog, shared.
export function ConfirmDialog({
    open,
    title,
    description,
    detail,
    confirmLabel,
    tone = "danger",
    isLoading = false,
    onConfirm,
    onClose,
}: ConfirmDialogProps) {
    const { t } = useLanguage();
    const bg = tone === "danger" ? "danger" : "warningContainer";
    const fg = tone === "danger" ? "onDanger" : "onWarningContainer";

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Portal>
                <Dialog.Positioner>
                    <Dialog.Backdrop />
                    <Dialog.Content borderRadius="surface" p={2} maxW="sm" w="full">
                        <Dialog.Header>
                            <Dialog.Title>{title}</Dialog.Title>
                        </Dialog.Header>

                        <Dialog.Body pt={4}>
                            <Stack gap={3}>
                                {description && (
                                    <Text textStyle="body" color="text">
                                        {description}
                                    </Text>
                                )}
                                {detail && (
                                    <Text textStyle="bodySm" color="muted">
                                        {detail}
                                    </Text>
                                )}
                            </Stack>
                        </Dialog.Body>

                        <Dialog.Footer gap={3} pt={2}>
                            <Button
                                variant="ghost"
                                color="muted"
                                _hover={{ bg: "border", color: "text" }}
                                onClick={onClose}
                                disabled={isLoading}
                                flex={1}
                                minH={{ base: 12, md: "auto" }}
                            >
                                {t('common.cancel')}
                            </Button>
                            <Button
                                bg={bg}
                                color={fg}
                                _hover={tone === "danger" ? { bg: "danger.hover" } : { bg: "warningContainer", opacity: 0.9 }}
                                onClick={onConfirm}
                                loading={isLoading}
                                flex={1}
                                minH={{ base: 12, md: "auto" }}
                            >
                                {confirmLabel}
                            </Button>
                        </Dialog.Footer>

                        <Dialog.CloseTrigger asChild>
                            <CloseButton size="sm" variant="ghost" aria-label={t('common.close')} disabled={isLoading} />
                        </Dialog.CloseTrigger>
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    );
}
