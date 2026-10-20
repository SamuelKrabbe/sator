import { Input, Stack, RadioGroup, Spinner, Flex } from "@chakra-ui/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { AppCombobox, toaster } from "@/components/ui";
import { FormDialog, FormField, useFieldErrors } from "@/components/common";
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

    const needsSourceStandard = source === "copy" || source === "share";
    const { errorFor, touch, reset, validate } = useFieldErrors({
        name: name.trim() === "" ? t('common.requiredError') : null,
        fromStandard: needsSourceStandard && fromStandardId === "" ? t('common.requiredError') : null,
    });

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
        reset();
    }, [open, reset]);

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

    const handleSubmit = useCallback(async () => {
        if (!validate()) return false;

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
    }, [validate, brandId, name, source, needsSourceStandard, fromStandardId, onCreated, t]);

    return (
        <FormDialog
            open={open}
            onClose={onClose}
            title={t('standards.addButton')}
            confirmLabel={t('standards.addButton')}
            onSubmit={handleSubmit}
            isSubmitting={isSubmitting}
        >
            <FormField label={t('standards.nameLabel')} errorText={nameError ?? errorFor("name")} required>
                <Input
                    value={name}
                    onChange={(e) => { setName(e.target.value); setNameError(null); }}
                    onBlur={() => touch("name")}
                />
            </FormField>

            <FormField label={t('standards.sourceLabel')}>
                <RadioGroup.Root
                    value={source}
                    onValueChange={(e) => handleSourceChange(e.value as StandardSource)}
                >
                    <Stack gap={2}>
                        <RadioGroup.Item value="empty" minH={{ base: 12, md: "auto" }}>
                            <RadioGroup.ItemHiddenInput />
                            <RadioGroup.ItemIndicator />
                            <RadioGroup.ItemText>{t('standards.sourceEmpty')}</RadioGroup.ItemText>
                        </RadioGroup.Item>
                        <RadioGroup.Item value="copy" minH={{ base: 12, md: "auto" }}>
                            <RadioGroup.ItemHiddenInput />
                            <RadioGroup.ItemIndicator />
                            <RadioGroup.ItemText>{t('standards.sourceCopy')}</RadioGroup.ItemText>
                        </RadioGroup.Item>
                        <RadioGroup.Item value="share" minH={{ base: 12, md: "auto" }}>
                            <RadioGroup.ItemHiddenInput />
                            <RadioGroup.ItemIndicator />
                            <RadioGroup.ItemText>{t('standards.sourceShare')}</RadioGroup.ItemText>
                        </RadioGroup.Item>
                    </Stack>
                </RadioGroup.Root>
            </FormField>

            {needsSourceStandard && (
                <FormField label={t('standards.sourceStandardLabel')} errorText={errorFor("fromStandard")} required>
                    {isLoadingAll ? (
                        <Flex align="center" justify="center" w="full" minH={{ base: 12, md: 10 }}>
                            <Spinner size="sm" />
                        </Flex>
                    ) : (
                        <AppCombobox
                            w="full"
                            label={t('standards.sourceStandardLabel')}
                            placeholder="—"
                            noMatchText={t('common.noMatch')}
                            value={fromStandardId}
                            onValueChange={(next) => { setFromStandardId(next); touch("fromStandard"); }}
                            options={standardOptions}
                        />
                    )}
                </FormField>
            )}
        </FormDialog>
    );
}
