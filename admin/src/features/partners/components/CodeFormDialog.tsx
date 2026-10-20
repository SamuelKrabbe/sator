import { Input, Field, Box, HStack, IconButton, Checkbox, Switch } from "@chakra-ui/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MdRefresh } from "react-icons/md";
import type { Brand, PartnerBrand, PartnerResponse } from "@/features/partners";
import { AppCombobox } from "@/components/ui";
import { FormDialog, FormField, useFieldErrors } from "@/components/common";
import { touchTarget } from "@/theme/density";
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

    const { errorFor, touch, reset, validate } = useFieldErrors({
        partner: partnerId === "" ? t('common.requiredError') : null,
        brand: brandId === "" ? t('common.requiredError') : null,
        code: value === "" ? t('common.requiredError') : value.length < 4 ? t('codeFormDialog.codeDigitsError') : null,
    });

    useEffect(() => {
        if (!open) return;
        reset();
        setCodeError(null);
        setRevoke(true);
        setPartnerId(code?.partner_id ?? defaultPartnerId ?? "");
        setBrandId(code?.brand_id ?? defaultBrandId ?? "");
        setValue(code?.code ?? "");
        setIsTest(code?.is_test ?? false);
        if (!code) void suggest();
    }, [open, code, defaultPartnerId, defaultBrandId, suggest, reset]);

    const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setValue(e.target.value.replace(/\D/g, "").slice(0, 4));
        setCodeError(null);
    };

    // Only an actual rotation raises the question; retyping the same code is not one.
    const codeIsChanging = isEdit && value.length === 4 && value !== code.code;
    const handleSubmit = async () => {
        if (!validate()) return false;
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
        <FormDialog
            open={open}
            onClose={onClose}
            title={isEdit ? t('codeFormDialog.editTitle') : t('codeFormDialog.addTitle')}
            confirmLabel={isEdit ? t('codeFormDialog.saveButton') : t('codeFormDialog.addConfirmButton')}
            onSubmit={handleSubmit}
            isSubmitting={isLoading}
            closeOnInteractOutside={false}
        >
            <FormField label={t('codeFormDialog.partnerLabel')} errorText={errorFor("partner")} required>
                <AppCombobox
                    w="full"
                    disabled={isEdit}
                    label={t('codeFormDialog.partnerLabel')}
                    placeholder="—"
                    noMatchText={t('common.noMatch')}
                    value={partnerId}
                    onValueChange={(next) => { setPartnerId(next); touch("partner"); }}
                    options={partnerOptions}
                />
            </FormField>
            <FormField label={t('codeFormDialog.brandLabel')} errorText={errorFor("brand")} required>
                <AppCombobox
                    w="full"
                    label={t('codeFormDialog.brandLabel')}
                    placeholder="—"
                    noMatchText={t('common.noMatch')}
                    value={brandId}
                    onValueChange={(next) => { setBrandId(next); touch("brand"); }}
                    options={brandOptions}
                />
            </FormField>
            <HStack align="start" gap={2}>
                <Box flex="1" minW={0}>
                    <FormField
                        label={t('codeFormDialog.codeLabel')}
                        errorText={codeError ?? errorFor("code")}
                        required
                        counter={{ length: value.length, max: 4 }}
                    >
                        <Input value={value} onChange={handleCodeChange} onBlur={() => touch("code")} placeholder="0000"
                            inputMode="numeric" maxLength={4} fontFamily="mono" autoComplete="off" />
                    </FormField>
                </Box>
                {/* Aligned with the input, past the label above it. */}
                <IconButton aria-label={t('codeFormDialog.codeGenerateAria')} variant="ghost" size="sm"
                    {...touchTarget("sm")} borderRadius="full" mt={6}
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
                <Switch.Root checked={isTest} onCheckedChange={(e) => setIsTest(e.checked === true)} minH={{ base: 12, md: "auto" }}>
                    <Switch.HiddenInput />
                    <Switch.Control>
                        <Switch.Thumb />
                    </Switch.Control>
                    <Switch.Label textStyle="body" color="text">{t('codeFormDialog.isTestLabel')}</Switch.Label>
                </Switch.Root>
                <Field.HelperText textStyle="bodySm" color="muted">{t('codeFormDialog.isTestHelp')}</Field.HelperText>
            </Field.Root>
        </FormDialog>
    );
}
