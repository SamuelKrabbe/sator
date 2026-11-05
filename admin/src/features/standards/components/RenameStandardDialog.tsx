import { Input, RadioGroup, Stack } from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { toaster } from "@/components/ui";
import { FormDialog, FormField, useFieldErrors } from "@/components/common";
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

    const { errorFor, touch, reset, validate } = useFieldErrors({
        name: name.trim() === "" ? t('common.requiredError') : null,
    });

    useEffect(() => {
        if (!standard) return;
        setName(standard.name);
        setDetach(false);
        setNameError(null);
        reset();
    }, [standard, reset]);

    const handleSubmit = useCallback(async () => {
        if (!standard) return;
        if (!validate()) return false;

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
    }, [standard, validate, name, isShared, detach, onRenamed, t]);

    return (
        <FormDialog
            open={open}
            onClose={onClose}
            title={t('standards.renameTitle')}
            confirmLabel={t('common.save')}
            onSubmit={handleSubmit}
            isSubmitting={isSubmitting}
            fullScreenBelowMd={false}
        >
            <FormField label={t('standards.nameLabel')} errorText={nameError ?? errorFor("name")} required>
                <Input
                    value={name}
                    onChange={(e) => { setName(e.target.value); setNameError(null); }}
                    onBlur={() => touch("name")}
                />
            </FormField>

            {isShared && standard && (
                // Uma escolha, não duas ações: como botões preenchidos era um segundo primário ao lado de Salvar.
                <RadioGroup.Root
                    value={detach ? "detach" : "keep"}
                    onValueChange={(e) => setDetach(e.value === "detach")}
                >
                    <Stack gap={2}>
                        <RadioGroup.Label textStyle="body" color="text">
                            {t('standards.renameSharedQuestion', {
                                brands: standard.shared_with.map((b) => b.brand_name).join(", "),
                            })}
                        </RadioGroup.Label>
                        <RadioGroup.Item value="keep" minH={{ base: 12, md: "auto" }}>
                            <RadioGroup.ItemHiddenInput />
                            <RadioGroup.ItemIndicator />
                            <RadioGroup.ItemText>{t('standards.renameKeepSharing')}</RadioGroup.ItemText>
                        </RadioGroup.Item>
                        <RadioGroup.Item value="detach" minH={{ base: 12, md: "auto" }}>
                            <RadioGroup.ItemHiddenInput />
                            <RadioGroup.ItemIndicator />
                            <RadioGroup.ItemText>{t('standards.renameDetach')}</RadioGroup.ItemText>
                        </RadioGroup.Item>
                    </Stack>
                </RadioGroup.Root>
            )}
        </FormDialog>
    );
}
