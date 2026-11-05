import type { ReactNode } from "react";
import { Button, CloseButton, Dialog, Stack, Text, Portal } from "@chakra-ui/react";
import { useLanguage } from "@/i18n";

interface ConfirmDialogProps {
    open: boolean;
    title: string;
    /** O que a ação faz, nas palavras do usuário. Omitido quando o título já diz tudo. */
    description?: string;
    /** Uma segunda linha para a parte que não se desfaz. */
    detail?: string;
    confirmLabel: string;
    tone?: "danger" | "warning";
    isLoading?: boolean;
    confirmDisabled?: boolean;
    /** Um resultado sem nada a cancelar. */
    hideCancel?: boolean;
    /** Conteúdo além das duas linhas, por exemplo a lista do que a ação afeta. */
    children?: ReactNode;
    onConfirm: () => void;
    onClose: () => void;
}

/** Confirmar no lugar trocava um ícone por "Confirmar" numa linha de cinco botões, apertando-a
    sem dizer o que faria; este é o diálogo da superfície de conta, compartilhado. */
export function ConfirmDialog({
    open,
    title,
    description,
    detail,
    confirmLabel,
    tone = "danger",
    isLoading = false,
    confirmDisabled = false,
    hideCancel = false,
    children,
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
                                {children}
                            </Stack>
                        </Dialog.Body>

                        <Dialog.Footer gap={3} pt={2}>
                            {!hideCancel && (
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
                            )}
                            <Button
                                bg={bg}
                                color={fg}
                                _hover={tone === "danger" ? { bg: "danger.hover" } : { bg: "warningContainer", opacity: 0.9 }}
                                onClick={onConfirm}
                                loading={isLoading}
                                disabled={confirmDisabled}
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
