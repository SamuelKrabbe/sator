import { CloseButton, Dialog, Button, Input, Stack, Field, Box, HStack, IconButton, Checkbox, Portal, Switch } from "@chakra-ui/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MdRefresh } from "react-icons/md";
import type { Brand, PartnerBrand, PartnerResponse } from "@/features/partners";
import { AppCombobox } from "@/components/ui";
import { FormField } from "@/components/common";
import { useLanguage } from "@/i18n";

export interface CodeSubmitData {
    partner_id: string;
    brand_id: string;
    code: string;
    is_test: boolean;
    revoke_sessions?: boolean;
}

interface Props {
    open: boolean;
    code: PartnerBrand | null;
    partners: PartnerResponse[];
    brands: Brand[];
    defaultPartnerId?: string;
    defaultBrandId?: string;
    onClose: () => void;
    onSubmit: (data: CodeSubmitData) => Promise<void>;
    onSuggestCode: () => Promise<string>;
}

export function CodeFormDialog({ open, code, partners, brands, defaultPartnerId, defaultBrandId, onClose, onSubmit, onSuggestCode }: Props) {
    const { t } = useLanguage();
    const isEdit = !!code;
    const isMountedRef = useRef(false);
    const partnerOptions = useMemo(() => partners.map((p) => ({ value: p.id, label: p.name })), [partners]);
    const brandOptions = useMemo(() => brands.map((b) => ({ value: b.id, label: b.name })), [brands]);
    const [partnerId, setPartnerId] = useState("");
    const [brandId, setBrandId] = useState("");
    const [value, setValue] = useState("");
    const [codeError, setCodeError] = useState<string | null>(null);
    const [isSuggesting, setIsSuggesting] = useState(false);
    // Defaults to revoking: a code rotated because it leaked must not keep its sessions.
    const [revoke, setRevoke] = useState(true);
    const [isTest, setIsTest] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        isMountedRef.current = true;
        return () => { isMountedRef.current = false; };
    }, []);

    const suggest = useCallback(async () => {
        setIsSuggesting(true);
        try {
            const next = await onSuggestCode();
            if (!isMountedRef.current) return;
            setValue(next);
            setCodeError(null);
        } catch {
            if (isMountedRef.current) setCodeError(t('codeFormDialog.codeGenerateError'));
        } finally {
            if (isMountedRef.current) setIsSuggesting(false);
        }
    }, [onSuggestCode, t]);

    useEffect(() => {
        if (!open) return;
        setCodeError(null);
        setRevoke(true);
        setPartnerId(code?.partner_id ?? defaultPartnerId ?? "");
        setBrandId(code?.brand_id ?? defaultBrandId ?? "");
        setValue(code?.code ?? "");
        setIsTest(code?.is_test ?? false);
        if (!code) void suggest();
    }, [open, code, defaultPartnerId, defaultBrandId, suggest]);

    const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
        setValue(digits);
        setCodeError(digits.length > 0 && digits.length < 4 ? t('codeFormDialog.codeDigitsError') : null);
    };

    // Only an actual rotation raises the question; retyping the same code is not one.
    const codeIsChanging = isEdit && value.length === 4 && value !== code.code;
    const isValid = partnerId !== "" && brandId !== "" && value.length === 4;

    const handleSubmit = async () => {
        if (!isValid) return;
        setIsLoading(true);
        try {
            await onSubmit({
                partner_id: partnerId,
                brand_id: brandId,
                code: value,
                is_test: isTest,
                ...(codeIsChanging ? { revoke_sessions: revoke } : {}),
            });
            onClose();
        } catch {
            // The grid has already shown the toast; the dialog stays open to correct.
        } finally {
            if (isMountedRef.current) setIsLoading(false);
        }
    };

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()} closeOnInteractOutside={false}>
            <Portal>
                <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                    <Dialog.Backdrop />
                    <Dialog.Content borderRadius="surface" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto">
                        <Dialog.Header>
                            <Dialog.Title>{isEdit ? t('codeFormDialog.editTitle') : t('codeFormDialog.addTitle')}</Dialog.Title>
                        </Dialog.Header>
                        <Dialog.Body>
                            <Stack gap={4}>
                                <FormField label={t('codeFormDialog.partnerLabel')}>
                                    <AppCombobox
                                        w="full"
                                        disabled={isEdit}
                                        label={t('codeFormDialog.partnerLabel')}
                                        placeholder="—"
                                        noMatchText={t('common.noMatch')}
                                        value={partnerId}
                                        onValueChange={setPartnerId}
                                        options={partnerOptions}
                                    />
                                </FormField>
                                <FormField label={t('codeFormDialog.brandLabel')}>
                                    <AppCombobox
                                        w="full"
                                        label={t('codeFormDialog.brandLabel')}
                                        placeholder="—"
                                        noMatchText={t('common.noMatch')}
                                        value={brandId}
                                        onValueChange={setBrandId}
                                        options={brandOptions}
                                    />
                                </FormField>
                                <HStack align="end">
                                    <Box flex="1">
                                        <FormField label={t('codeFormDialog.codeLabel')} errorText={codeError ?? undefined}>
                                            <Input value={value} onChange={handleCodeChange} placeholder="0000"
                                                inputMode="numeric" maxLength={4} fontFamily="mono" />
                                        </FormField>
                                    </Box>
                                    <IconButton aria-label={t('codeFormDialog.codeGenerateAria')} variant="ghost" size="sm"
                                        onClick={suggest} loading={isSuggesting} color="primary" _hover={{ bg: "primaryContainer" }}>
                                        <MdRefresh />
                                    </IconButton>
                                </HStack>
                                {codeIsChanging && (
                                    <Field.Root>
                                        <Checkbox.Root checked={revoke} onCheckedChange={(e) => setRevoke(e.checked === true)} alignItems="flex-start">
                                            <Checkbox.HiddenInput />
                                            <Checkbox.Control mt={1}
                                                _checked={{ bg: "primary", borderColor: "primary", color: "onPrimary" }} />
                                            <Checkbox.Label textStyle="body" color="text">{t('codeFormDialog.revokeOnCodeChangeLabel')}</Checkbox.Label>
                                        </Checkbox.Root>
                                        <Field.HelperText textStyle="bodySm" color="muted">{t('codeFormDialog.revokeOnCodeChangeHelp')}</Field.HelperText>
                                    </Field.Root>
                                )}
                                <Field.Root>
                                    <Switch.Root checked={isTest} onCheckedChange={(e) => setIsTest(e.checked === true)}>
                                        <Switch.HiddenInput />
                                        <Switch.Control>
                                            <Switch.Thumb />
                                        </Switch.Control>
                                        <Switch.Label textStyle="body" color="text">{t('codeFormDialog.isTestLabel')}</Switch.Label>
                                    </Switch.Root>
                                    <Field.HelperText textStyle="bodySm" color="muted">{t('codeFormDialog.isTestHelp')}</Field.HelperText>
                                </Field.Root>
                            </Stack>
                        </Dialog.Body>
                        <Dialog.Footer gap={3}>
                            <Button variant="ghost" color="muted" _hover={{ bg: "border", color: "text" }} onClick={onClose} disabled={isLoading}>
                                {t('common.cancel')}
                            </Button>
                            <Button bg="primary" color="onPrimary" _hover={{ bg: "primaryHover" }} onClick={handleSubmit}
                                loading={isLoading} disabled={!isValid}>
                                {isEdit ? t('codeFormDialog.saveButton') : t('codeFormDialog.addConfirmButton')}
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
