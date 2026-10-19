import { CloseButton, Dialog, Button, Input, Stack, RadioGroup, Spinner, Flex, Portal } from "@chakra-ui/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { AppCombobox, toaster } from "@/components/ui";
import { FormField } from "@/components/common";
import {
    type StandardResponse,
    type StandardSource,
    type StandardWithBrand,
    createStandard,
    getAllStandards,
} from "@/features/standards";
import { useLanguage } from "@/i18n";

interface Props {
    open: boolean;
    brandId: string;
    onClose: () => void;
    onCreated: (standard: StandardResponse) => void;
}

export function StandardDialog({ open, brandId, onClose, onCreated }: Props) {
    const { t } = useLanguage();
    const isMountedRef = useRef(false);

    const [name, setName] = useState("");
    const [source, setSource] = useState<StandardSource>("empty");
    const [fromStandardId, setFromStandardId] = useState("");
    const [allStandards, setAllStandards] = useState<StandardWithBrand[] | null>(null);
    const standardOptions = useMemo(
        () => (allStandards ?? []).map((s) => ({ value: s.id, label: `${s.name} — ${s.brand_name}` })),
        [allStandards],
    );
    const [isLoadingAll, setIsLoadingAll] = useState(false);
    const [nameError, setNameError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        if (!open) return;
        setName("");
        setSource("empty");
        setFromStandardId("");
        setNameError(null);
        setAllStandards(null);
    }, [open]);

    // Loaded lazily — only once the user actually needs the cross-brand
    // picker, since a plain empty-source create never touches it.
    useEffect(() => {
        if (!open) return;
        if (source === "empty") return;
        if (allStandards !== null || isLoadingAll) return;

        setIsLoadingAll(true);
        getAllStandards()
            .then((fresh) => {
                if (!isMountedRef.current) return;
                setAllStandards(fresh);
            })
            .catch(() => {
                if (!isMountedRef.current) return;
                setAllStandards([]);
            })
            .finally(() => {
                if (isMountedRef.current) setIsLoadingAll(false);
            });
    }, [open, source, allStandards, isLoadingAll]);

    const handleSourceChange = useCallback((next: StandardSource) => {
        setSource(next);
        setFromStandardId("");
    }, []);

    const needsSourceStandard = source === "copy" || source === "share";
    const isValid = name.trim() !== "" && (!needsSourceStandard || fromStandardId !== "");

    const handleSubmit = useCallback(async () => {
        if (!isValid) return;

        setIsSubmitting(true);
        setNameError(null);
        try {
            const created = await createStandard(brandId, {
                name: name.trim(),
                source,
                from_standard_id: needsSourceStandard ? fromStandardId : undefined,
            });
            onCreated(created);
            toaster.create({
                title: t('standards.addedToast'),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch (err) {
            if (err instanceof ApiError && err.status === 409) {
                setNameError(t('standards.duplicateName'));
            } else {
                toaster.create({
                    title: t('standards.addErrorToast'),
                    description: t('standards.saveErrorDescription'),
                    type: "error",
                    duration: 4000,
                    closable: true,
                });
            }
        } finally {
            if (isMountedRef.current) setIsSubmitting(false);
        }
    }, [isValid, brandId, name, source, needsSourceStandard, fromStandardId, onCreated, t]);

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Portal>
                <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                    <Dialog.Backdrop />
                    <Dialog.Content borderRadius="surface" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto">
                        <Dialog.Header>
                            <Dialog.Title>{t('standards.addButton')}</Dialog.Title>
                        </Dialog.Header>
                        <Dialog.Body>
                            <Stack gap={4}>
                                <FormField label={t('standards.nameLabel')} errorText={nameError ?? undefined}>
                                    <Input
                                        value={name}
                                        onChange={(e) => { setName(e.target.value); setNameError(null); }}
                                    />
                                </FormField>

                                <FormField label={t('standards.sourceLabel')}>
                                    <RadioGroup.Root
                                        value={source}
                                        onValueChange={(e) => handleSourceChange(e.value as StandardSource)}
                                    >
                                        <Stack gap={2}>
                                            <RadioGroup.Item value="empty">
                                                <RadioGroup.ItemHiddenInput />
                                                <RadioGroup.ItemIndicator />
                                                <RadioGroup.ItemText>{t('standards.sourceEmpty')}</RadioGroup.ItemText>
                                            </RadioGroup.Item>
                                            <RadioGroup.Item value="copy">
                                                <RadioGroup.ItemHiddenInput />
                                                <RadioGroup.ItemIndicator />
                                                <RadioGroup.ItemText>{t('standards.sourceCopy')}</RadioGroup.ItemText>
                                            </RadioGroup.Item>
                                            <RadioGroup.Item value="share">
                                                <RadioGroup.ItemHiddenInput />
                                                <RadioGroup.ItemIndicator />
                                                <RadioGroup.ItemText>{t('standards.sourceShare')}</RadioGroup.ItemText>
                                            </RadioGroup.Item>
                                        </Stack>
                                    </RadioGroup.Root>
                                </FormField>

                                {needsSourceStandard && (
                                    <FormField label={t('standards.sourceStandardLabel')}>
                                        {isLoadingAll ? (
                                            <Flex align="center" justify="center" w="full" minH="40px">
                                                <Spinner size="sm" />
                                            </Flex>
                                        ) : (
                                            <AppCombobox
                                                w="full"
                                                label={t('standards.sourceStandardLabel')}
                                                placeholder="—"
                                                noMatchText={t('common.noMatch')}
                                                value={fromStandardId}
                                                onValueChange={setFromStandardId}
                                                options={standardOptions}
                                            />
                                        )}
                                    </FormField>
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
                                {t('standards.addButton')}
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
