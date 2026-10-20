import {
    Input,
    Stack,
    Field,
    Text,
    Checkbox,
    Switch,
} from "@chakra-ui/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type Brand, type PartnerResponse, type DefaultBrsBrandInfo } from "@/features/partners";
import { useImageURL } from "@/features/images";
import { AppCombobox } from "@/components/ui";
import { FormDialog, FormField, useFieldErrors } from "@/components/common";
import { LogoUploadField } from "@/components/common/LogoUploadField";
import { LogoInkReadout, LogoPlateField } from "@/components/common/logoArtwork";
import { useLogoFacts } from "@/components/common/logoInk";
import type { LogoPlate } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";

interface BrandFormData {
    name: string;
}

const EMPTY_FORM: BrandFormData = {
    name: "",
};

export interface BrandSubmitData extends BrandFormData {
    partner_id: string;
    logo?: File;
    logo_plate?: LogoPlate;
    can_sell_brs?: boolean;
    is_default_brs_brand?: boolean;
}

interface Props {
    open: boolean;
    brand?: Brand | null;
    partners: PartnerResponse[];
    defaultPartnerId?: string;
    onClose: () => void;
    onChange: () => void;
    onSubmit: (data: BrandSubmitData) => Promise<void>;
    onGetDefaultBrsBrandInfo: () => Promise<DefaultBrsBrandInfo | null>;
}

export function BrandFormDialog({
    open,
    brand,
    partners,
    defaultPartnerId,
    onClose,
    onChange,
    onSubmit,
    onGetDefaultBrsBrandInfo,
}: Props) {
    const partnerOptions = useMemo(() => partners.map((p) => ({ value: p.id, label: p.name })), [partners]);
    const { t } = useLanguage();
    const isEdit = !!brand;
    const isMountedRef = useRef(false);

    const [form, setForm] = useState<BrandFormData>(EMPTY_FORM);
    const [partnerId, setPartnerId] = useState("");
    const [logoFile, setLogoFile] = useState<File | null>(null);
    const [logoPlate, setLogoPlate] = useState<LogoPlate>("light");
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [canSellBrs, setCanSellBrs] = useState(false);
    const [isDefaultBrsBrand, setIsDefaultBrsBrand] = useState(false);
    // Edit sends only flags that moved off this snapshot, so another admin's change in the meantime survives.
    const brsSnapshotRef = useRef({ canSellBrs: false, isDefaultBrsBrand: false });
    const [defaultBrsBrandInfo, setDefaultBrsBrandInfo] = useState<DefaultBrsBrandInfo | null>(null);

    // Resolves the already-persisted logo (edit mode) via a presigned URL;
    // a newly selected but unsubmitted file is previewed locally instead.
    const { url: existingLogoUrl } = useImageURL(brand?.logo_image_id);

    const { errorFor, touch, reset, validate } = useFieldErrors({
        partner: partnerId === "" ? t('common.requiredError') : null,
        name: form.name.trim() === "" ? t('common.requiredError') : null,
        logo: !isEdit && !logoFile ? t('partnersBrandsDialog.logoRequiredError') : null,
    });

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        if (!open) return;

        reset();
        setUploadError(null);
        setLogoFile(null);
        setLogoPlate(brand?.logo_plate ?? "light");
        setDefaultBrsBrandInfo(null);
        setPartnerId(brand ? brand.partner_id : (defaultPartnerId ?? ""));

        if (brand) {
            setForm({
                name: brand.name,
            });
            setCanSellBrs(brand.can_sell_brs);
            setIsDefaultBrsBrand(brand.is_default_brs_brand);
            brsSnapshotRef.current = {
                canSellBrs: brand.can_sell_brs,
                isDefaultBrsBrand: brand.is_default_brs_brand,
            };

            // Supplementary hint only; the form is usable without it.
            onGetDefaultBrsBrandInfo()
                .then((info) => {
                    if (!isMountedRef.current) return;
                    setDefaultBrsBrandInfo(info);
                })
                .catch(() => {
                    if (!isMountedRef.current) return;
                    setDefaultBrsBrandInfo(null);
                });
            return;
        }

        setForm(EMPTY_FORM);
        setCanSellBrs(false);
        setIsDefaultBrsBrand(false);

        // Supplementary hint only; the form is usable without it.
        onGetDefaultBrsBrandInfo()
            .then((info) => {
                if (!isMountedRef.current) return;
                setDefaultBrsBrandInfo(info);
            })
            .catch(() => {
                if (!isMountedRef.current) return;
                setDefaultBrsBrandInfo(null);
            });
    }, [brand, open, onGetDefaultBrsBrandInfo, defaultPartnerId, reset]);

    // Local object URL preview for the newly selected file; revoked whenever
    // it's replaced or cleared so it doesn't leak.
    useEffect(() => {
        if (!logoFile) {
            setPreviewUrl(null);
            return;
        }
        const url = URL.createObjectURL(logoFile);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [logoFile]);

    // Mirrors the default_brs_brand_must_sell_brs check constraint, so unchecking the
    // licence never leaves a state the backend rejects.
    const handleCanSellBrsChange = useCallback((checked: boolean) => {
        setCanSellBrs(checked);
        if (!checked) setIsDefaultBrsBrand(false);
    }, []);

    const displayUrl = previewUrl ?? existingLogoUrl ?? null;
    const logoFacts = useLogoFacts(displayUrl);

    const handleSubmit = useCallback(async () => {
        if (!validate()) return false;

        setIsLoading(true);

        try {
            await onSubmit({
                ...form,
                partner_id: partnerId,
                logo: logoFile ?? undefined,
                logo_plate: logoPlate,
                ...(!isEdit || canSellBrs !== brsSnapshotRef.current.canSellBrs ? { can_sell_brs: canSellBrs } : {}),
                ...(!isEdit || isDefaultBrsBrand !== brsSnapshotRef.current.isDefaultBrsBrand
                    ? { is_default_brs_brand: isDefaultBrsBrand }
                    : {}),
            });
            onClose();
            onChange();
        } catch {
            // The grid has already toasted; the dialog stays open so the input survives.
        } finally {
            if (isMountedRef.current) setIsLoading(false);
        }
    }, [form, partnerId, logoFile, logoPlate, validate, canSellBrs, isDefaultBrsBrand, isEdit, onSubmit, onClose, onChange]);

    return (
        <FormDialog
            open={open}
            onClose={onClose}
            title={isEdit ? t('partnersBrandFormDialog.editTitle') : t('partnersBrandFormDialog.addTitle')}
            confirmLabel={isEdit ? t('partnersBrandFormDialog.saveButton') : t('partnersBrandFormDialog.addConfirmButton')}
            onSubmit={handleSubmit}
            isSubmitting={isLoading}
            closeOnInteractOutside={false}
        >
            <FormField label={t('partnersBrandFormDialog.partnerLabel')} errorText={errorFor("partner")} required>
                <AppCombobox
                    w="full"
                    label={t('partnersBrandFormDialog.partnerLabel')}
                    placeholder="—"
                    noMatchText={t('common.noMatch')}
                    value={partnerId}
                    onValueChange={(next) => { setPartnerId(next); touch("partner"); }}
                    options={partnerOptions}
                />
            </FormField>

            <FormField label={t('partnersBrandFormDialog.nameLabel')} errorText={errorFor("name")} required>
                <Input
                    value={form.name}
                    onChange={(e) =>
                        setForm((prev) => ({
                            ...prev,
                            name: e.target.value,
                        }))
                    }
                    onBlur={() => touch("name")}
                    placeholder={t('partnersBrandFormDialog.namePlaceholder')}
                />
            </FormField>

            <LogoUploadField
                label={t('partnersBrandFormDialog.logoLabel')}
                file={logoFile}
                displayUrl={displayUrl}
                errorText={uploadError ?? errorFor("logo")}
                required={!isEdit}
                onFileChange={(file) => { setLogoFile(file); setUploadError(null); }}
                onReject={setUploadError}
                inputTestId="brand-logo-input"
            />

            {/* Only once there is artwork: a plate over nothing is a guess. A
                local file is same-origin, so no bucket CORS. */}
            {displayUrl && (
                <Stack gap={4}>
                    <LogoPlateField
                        name={form.name || t('partnersBrandFormDialog.logoLabel')}
                        url={displayUrl}
                        plate={logoPlate}
                        onPlateChange={setLogoPlate}
                    />
                    <LogoInkReadout ink={logoFacts?.ink} />
                </Stack>
            )}

            <Field.Root>
                <Checkbox.Root
                    checked={canSellBrs}
                    onCheckedChange={(e) => handleCanSellBrsChange(e.checked === true)}
                    alignItems="flex-start"
                >
                    <Checkbox.HiddenInput />
                    <Checkbox.Control
                        mt={1}
                        _checked={{
                            bg: "primary",
                            borderColor: "primary",
                            color: "onPrimary",
                        }}
                    />
                    <Checkbox.Label textStyle="body" color="text">
                        {t('partnersBrandFormDialog.canSellBrsLabel')}
                    </Checkbox.Label>
                </Checkbox.Root>
            </Field.Root>

            <Field.Root>
                <Switch.Root
                    checked={isDefaultBrsBrand}
                    disabled={!canSellBrs}
                    onCheckedChange={(e) => setIsDefaultBrsBrand(e.checked === true)}
                    minH={{ base: 12, md: "auto" }}
                >
                    <Switch.HiddenInput />
                    <Switch.Control>
                        <Switch.Thumb />
                    </Switch.Control>
                    <Switch.Label textStyle="body" color="text">
                        {t('partnersBrandFormDialog.isDefaultBrsBrandLabel')}
                    </Switch.Label>
                </Switch.Root>

                {defaultBrsBrandInfo && defaultBrsBrandInfo.id !== brand?.id && (
                    <Text textStyle="bodySm" color="muted" mt={1}>
                        {t('partnersBrandFormDialog.isDefaultBrsBrandHint', {
                            brand: defaultBrsBrandInfo.name,
                        })}
                    </Text>
                )}
            </Field.Root>
        </FormDialog>
    );
}
