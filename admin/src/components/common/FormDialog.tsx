import { Button, Dialog, Portal, Stack, useBreakpointValue } from "@chakra-ui/react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { touchTarget } from "@/theme/density";
import { useLanguage } from "@/i18n";
import { useFocusFirstInvalid } from "./useFieldErrors";
import { FullScreenDialogBar } from "./FullScreenDialogBar";

export interface FormDialogProps {
    open: boolean;
    onClose: () => void;
    title: string;
    confirmLabel: string;
    /** Return false when validation failed: the first invalid field then takes focus. */
    onSubmit: () => boolean | void | Promise<boolean | void>;
    isSubmitting?: boolean;
    /** M3 keeps a one-field form a basic dialog; longer ones go full-screen below md. */
    fullScreenBelowMd?: boolean;
    closeOnInteractOutside?: boolean;
    /** From md, room for a long grouped form (cultivar details) instead of the recipe's width. */
    wide?: boolean;
    children: ReactNode;
}

const FIELD_SELECTOR = 'input:not([type="hidden"]):not([type="file"]):not([disabled]), textarea:not([disabled]), button:not([disabled])';

// Where focus lands on open: the first control, as zag's default did when the body led the dialog.
function firstField(formId: string): HTMLElement | null {
    const form = document.getElementById(formId);
    if (!form) return null;
    const candidates = Array.from(form.querySelectorAll<HTMLElement>(FIELD_SELECTOR));
    // Tab reaches only the checked radio of a group, so an unchecked one is not a stop.
    return candidates.find((el) => !(el instanceof HTMLInputElement && el.type === "radio" && !el.checked)) ?? null;
}

// Every form dialog's shell. The confirm is a submit button bound by `form=`, so Enter in a
// single-line field submits from either layout.
export function FormDialog({
    open,
    onClose,
    title,
    confirmLabel,
    onSubmit,
    isSubmitting = false,
    fullScreenBelowMd = true,
    closeOnInteractOutside,
    wide = false,
    children,
}: FormDialogProps) {
    const { t } = useLanguage();
    const formId = useId();
    const compact = useBreakpointValue({ base: true, md: false }, { ssr: false }) ?? false;
    const [isScrolled, setIsScrolled] = useState(false);
    const { containerRef, focusFirstInvalid } = useFocusFirstInvalid();

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (isSubmitting) return;
        if ((await onSubmit()) === false) focusFirstInvalid();
    };

    // Reset on open: the bar's X and a successful save close without passing through here.
    const [prevOpen, setPrevOpen] = useState(open);
    if (open !== prevOpen) {
        setPrevOpen(open);
        if (open) setIsScrolled(false);
    }

    const handleOpenChange = ({ open: next }: { open: boolean }) => {
        // Escape and the backdrop would otherwise drop a save still in flight.
        if (next || isSubmitting) return;
        onClose();
    };

    const form = (
        <form ref={containerRef} id={formId} noValidate onSubmit={handleSubmit}>
            <Stack gap={4}>{children}</Stack>
        </form>
    );

    if (fullScreenBelowMd && compact) {
        return (
            <Dialog.Root
                open={open}
                onOpenChange={handleOpenChange}
                closeOnInteractOutside={closeOnInteractOutside}
                initialFocusEl={() => firstField(formId)}
                motionPreset="slide-in-bottom"
            >
                <Portal>
                    {/* Geometry on positioner and content both: the recipe base outranks size="full". */}
                    <Dialog.Positioner p={0} pt={0} pb={0} px={0} alignItems="stretch" overflow="hidden">
                        <Dialog.Backdrop />
                        <Dialog.Content
                            w="100vw"
                            maxW="100vw"
                            h="100dvh"
                            maxH="100dvh"
                            m={0}
                            borderRadius="none"
                            boxShadow="none"
                        >
                            <FullScreenDialogBar
                                title={title}
                                onClose={onClose}
                                closeDisabled={isSubmitting}
                                isScrolled={isScrolled}
                                action={
                                    <Button
                                        type="submit"
                                        form={formId}
                                        variant="ghost"
                                        color="primary"
                                        _hover={{ bg: "primaryContainer" }}
                                        borderRadius="full"
                                        px={3}
                                        {...touchTarget("sm")}
                                        loading={isSubmitting}
                                    >
                                        {confirmLabel}
                                    </Button>
                                }
                            />
                            <Dialog.Body
                                flex="1"
                                overflowY="auto"
                                overscrollBehavior="contain"
                                ps="max(var(--chakra-spacing-4), env(safe-area-inset-left))"
                                pe="max(var(--chakra-spacing-4), env(safe-area-inset-right))"
                                pt={2}
                                pb="calc(var(--chakra-spacing-6) + env(safe-area-inset-bottom))"
                                onScroll={(e) => setIsScrolled(e.currentTarget.scrollTop > 0)}
                            >
                                {form}
                            </Dialog.Body>
                        </Dialog.Content>
                    </Dialog.Positioner>
                </Portal>
            </Dialog.Root>
        );
    }

    // M3 basic dialog: Cancel and one filled confirm, no close icon beside them.
    return (
        <Dialog.Root
            open={open}
            onOpenChange={handleOpenChange}
            closeOnInteractOutside={closeOnInteractOutside}
            initialFocusEl={() => firstField(formId)}
        >
            <Portal>
                <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                    <Dialog.Backdrop />
                    <Dialog.Content
                        borderRadius="surface"
                        p={2}
                        my="auto"
                        maxH="calc(100dvh - 2rem)"
                        overflowY="auto"
                        maxW={wide ? { md: "2xl" } : undefined}
                    >
                        <Dialog.Header pe={{ base: 4, md: 6 }}>
                            <Dialog.Title>{title}</Dialog.Title>
                        </Dialog.Header>
                        <Dialog.Body>{form}</Dialog.Body>
                        <Dialog.Footer gap={3}>
                            <Button
                                variant="ghost"
                                color="muted"
                                _hover={{ bg: "border", color: "text" }}
                                minH={{ base: 12, md: "auto" }}
                                onClick={onClose}
                                disabled={isSubmitting}
                            >
                                {t('common.cancel')}
                            </Button>
                            <Button
                                type="submit"
                                form={formId}
                                bg="primary"
                                color="onPrimary"
                                _hover={{ bg: "primaryHover" }}
                                minH={{ base: 12, md: "auto" }}
                                loading={isSubmitting}
                            >
                                {confirmLabel}
                            </Button>
                        </Dialog.Footer>
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    );
}
