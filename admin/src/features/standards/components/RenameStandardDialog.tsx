import { CloseButton, Dialog, Button, Input, Stack, Text, Portal } from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { toaster } from "@/components/ui";
import { FormField } from "@/components/common";
import { type StandardResponse, updateStandard } from "@/features/standards";
import { useLanguage } from "@/i18n";

interface Props {
    standard: StandardResponse | null;
    onClose: () => void;
    onRenamed: (standard: StandardResponse) => void;
}

export function RenameStandardDialog({ standard, onClose, onRenamed }: Props) {
    const { t } = useLanguage();
    const isMountedRef = useRef(false);
    const open = !!standard;
    const isShared = (standard?.shared_with.length ?? 0) > 0;

    const [name, setName] = useState("");
    const [detach, setDetach] = useState(false);
    const [nameError, setNameError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        if (!standard) return;
        setName(standard.name);
        setDetach(false);
        setNameError(null);
    }, [standard]);

    const isValid = name.trim() !== "";

    const handleSubmit = useCallback(async () => {
        if (!standard || !isValid) return;

        setIsSubmitting(true);
        setNameError(null);
        try {
            const updated = await updateStandard(standard.id, {
                name: name.trim(),
                ...(isShared && detach ? { detach: true } : {}),
            });
            onRenamed(updated);
            toaster.create({
                title: t('standards.renamedToast'),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch (err) {
            if (err instanceof ApiError && err.status === 409) {
                setNameError(t('standards.duplicateName'));
            } else {
                toaster.create({
                    title: t('standards.renameErrorToast'),
                    description: t('standards.saveErrorDescription'),
                    type: "error",
                    duration: 4000,
                    closable: true,
                });
            }
        } finally {
            if (isMountedRef.current) setIsSubmitting(false);
        }
    }, [standard, isValid, name, isShared, detach, onRenamed, t]);

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Portal>
                <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                    <Dialog.Backdrop />
                    <Dialog.Content borderRadius="surface" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto">
                        <Dialog.Header>
                            <Dialog.Title>{t('standards.renameTitle')}</Dialog.Title>
                        </Dialog.Header>
                        <Dialog.Body>
                            <Stack gap={4}>
                                <FormField label={t('standards.nameLabel')} errorText={nameError ?? undefined}>
                                    <Input
                                        value={name}
                                        onChange={(e) => { setName(e.target.value); setNameError(null); }}
                                    />
                                </FormField>

                                {isShared && standard && (
                                    <Stack gap={2}>
                                        <Text textStyle="body" color="text">
                                            {t('standards.renameSharedQuestion', {
                                                brands: standard.shared_with.map((b) => b.brand_name).join(", "),
                                            })}
                                        </Text>
                                        <Stack direction="row" gap={2}>
                                            <Button
                                                flex="1"
                                                size="sm"
                                                bg={!detach ? "primary" : "transparent"}
                                                color={!detach ? "onPrimary" : "text"}
                                                variant={!detach ? "solid" : "outline"}
                                                borderColor="border"
                                                _hover={{ bg: !detach ? "primaryHover" : "border" }}
                                                onClick={() => setDetach(false)}
                                            >
                                                {t('standards.renameKeepSharing')}
                                            </Button>
                                            <Button
                                                flex="1"
                                                size="sm"
                                                variant={detach ? "solid" : "outline"}
                                                bg={detach ? "surfaceContainer.high" : "transparent"}
                                                color="text"
                                                borderColor="border"
                                                _hover={{ bg: detach ? "surfaceContainer.highest" : "border" }}
                                                onClick={() => setDetach(true)}
                                            >
                                                {t('standards.renameDetach')}
                                            </Button>
                                        </Stack>
                                    </Stack>
                                )}
                            </Stack>
                        </Dialog.Body>

                        <Dialog.Footer gap={3}>
                            <Button
                                variant="ghost"
                                color="muted"
                                _hover={{ bg: "border", color: "text" }}
                                onClick={onClose}
                                disabled={isSubmitting}
                            >
                                {t('common.cancel')}
                            </Button>
                            <Button
                                bg="primary"
                                color="onPrimary"
                                _hover={{ bg: "primaryHover" }}
                                onClick={handleSubmit}
                                loading={isSubmitting}
                                disabled={!isValid}
                            >
                                {t('common.save')}
                            </Button>
                        </Dialog.Footer>
                        <Dialog.CloseTrigger asChild>
                            <CloseButton size="sm" variant="ghost" aria-label={t('common.close')}
                                disabled={isSubmitting} />
                        </Dialog.CloseTrigger>
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    );
}
