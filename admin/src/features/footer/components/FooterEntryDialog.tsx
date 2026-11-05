import { Input, RadioGroup, Stack } from "@chakra-ui/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FormDialog, FormField, useFieldErrors } from "@/components/common";
import { LogoUploadField } from "@/components/common/LogoUploadField";
import { LogoInkReadout, LogoPlateField } from "@/components/common/logoArtwork";
import { useLogoFacts } from "@/components/common/logoInk";
import { AppCombobox } from "@/components/ui";
import { useImageURL } from "@/features/images";
import type { PartnerResponse } from "@/features/partners";
import { useLanguage } from "@/i18n";
import type { LogoPlate } from "@/utils/logoPlate";
import { isWebsiteUrl } from "@/utils/formRules";
import type { CreateFooterEntryRequest, FooterEntry, UpdateFooterEntryRequest } from "../types";

type Kind = "partner" | "own";

interface Props {
    open: boolean;
    onClose: () => void;
    /** Presente para editar uma entrada própria; ausente para adicionar. */
    entry?: FooterEntry | null;
    /** Parceiros que ainda não estão no rodapé, os únicos que a API aceitaria. */
    partners: PartnerResponse[];
    onSubmit: (data: CreateFooterEntryRequest | UpdateFooterEntryRequest) => Promise<void>;
}

export function FooterEntryDialog({ open, onClose, entry, partners, onSubmit }: Props) {
    const { t } = useLanguage();
    const isEdit = !!entry;
    const isMountedRef = useRef(false);
    const partnerOptions = useMemo(() => partners.map((p) => ({ label: p.name, value: p.id })), [partners]);

    const [kind, setKind] = useState<Kind>("partner");
    const [partnerId, setPartnerId] = useState("");
    const [name, setName] = useState("");
    const [website, setWebsite] = useState("");
    const [logoFile, setLogoFile] = useState<File | null>(null);
    const [logoPlate, setLogoPlate] = useState<LogoPlate>("light");
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const { url: existingLogoUrl } = useImageURL(entry?.logo_image_id);

    const trimmedWebsite = website.trim();
    const own = kind === "own";
    const { errorFor, touch, reset, validate } = useFieldErrors({
        partner: !own && partnerId === "" ? t('common.requiredError') : null,
        name: own && name.trim() === "" ? t('common.requiredError') : null,
        logo: own && !isEdit && !logoFile ? t('partners.logoRequiredError') : null,
        website: own && !isWebsiteUrl(trimmedWebsite) ? t('footerEntryDialog.websiteError') : null,
    });

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    // Preenchido só ao abrir: um refetch por SSE com o formulário aberto não pode apagar o que foi digitado.
    useEffect(() => {
        if (!open) return;
        setKind(!entry && partners.length > 0 ? "partner" : "own");
        setPartnerId("");
        setName(entry?.name ?? "");
        setWebsite(entry?.website_url ?? "");
        setLogoFile(null);
        setLogoPlate(entry?.logo_plate ?? "light");
        setUploadError(null);
        reset();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, entry?.id]);

    useEffect(() => {
        if (!logoFile) {
            setPreviewUrl(null);
            return;
        }
        const url = URL.createObjectURL(logoFile);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [logoFile]);

    const displayUrl = previewUrl ?? existingLogoUrl ?? null;
    const logoFacts = useLogoFacts(kind === "own" ? displayUrl : null);

    const handleSubmit = useCallback(async () => {
        if (!validate()) return false;
        let data: CreateFooterEntryRequest | UpdateFooterEntryRequest;
        if (kind === "partner") {
            data = { partner_id: partnerId };
        } else if (isEdit) {
            // Site vazio vai como limpeza, então removê-lo no formulário o remove.
            data = { name: name.trim(), website_url: trimmedWebsite, logo_plate: logoPlate, logo: logoFile ?? undefined };
        } else {
            data = {
                name: name.trim(),
                logo: logoFile!,
                logo_plate: logoPlate,
                website_url: trimmedWebsite || undefined,
            };
        }

        setIsLoading(true);
        try {
            await onSubmit(data);
            onClose();
        } catch {
            // A página já mostrou o toast; o diálogo fica aberto para o que foi digitado sobreviver.
        } finally {
            if (isMountedRef.current) setIsLoading(false);
        }
    }, [validate, kind, partnerId, isEdit, name, trimmedWebsite, logoPlate, logoFile, onSubmit, onClose]);

    return (
        <FormDialog
            open={open}
            onClose={onClose}
            title={isEdit ? t('footerEntryDialog.editTitle') : t('footerEntryDialog.addTitle')}
            confirmLabel={isEdit ? t('common.save') : t('footerEntryDialog.addConfirm')}
            onSubmit={handleSubmit}
            isSubmitting={isLoading}
        >
            {!isEdit && (
                <FormField label={t('footerEntryDialog.kindLabel')}>
                    <RadioGroup.Root value={kind} onValueChange={(e) => setKind(e.value as Kind)}>
                        <Stack gap={2}>
                            <RadioGroup.Item value="partner" disabled={partners.length === 0} minH={{ base: 12, md: "auto" }}>
                                <RadioGroup.ItemHiddenInput />
                                <RadioGroup.ItemIndicator />
                                <RadioGroup.ItemText>{t('footerEntryDialog.kindPartner')}</RadioGroup.ItemText>
                            </RadioGroup.Item>
                            <RadioGroup.Item value="own" minH={{ base: 12, md: "auto" }}>
                                <RadioGroup.ItemHiddenInput />
                                <RadioGroup.ItemIndicator />
                                <RadioGroup.ItemText>{t('footerEntryDialog.kindOwn')}</RadioGroup.ItemText>
                            </RadioGroup.Item>
                        </Stack>
                    </RadioGroup.Root>
                </FormField>
            )}

            {!own ? (
                <FormField
                    label={t('footerEntryDialog.partnerLabel')}
                    helpText={partners.length === 0 ? t('footerEntryDialog.noPartnersHint') : t('footerEntryDialog.partnerHint')}
                    errorText={errorFor("partner")}
                    required
                >
                    <AppCombobox
                        w="full"
                        value={partnerId}
                        onValueChange={(next) => { setPartnerId(next); touch("partner"); }}
                        options={partnerOptions}
                        noMatchText={t('common.noMatch')}
                        placeholder={t('footerEntryDialog.partnerPlaceholder')}
                        label={t('footerEntryDialog.partnerLabel')}
                    />
                </FormField>
            ) : (
                <>
                    <FormField label={t('footerEntryDialog.nameLabel')} errorText={errorFor("name")} required>
                        <Input
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            onBlur={() => touch("name")}
                            placeholder={t('footerEntryDialog.namePlaceholder')}
                        />
                    </FormField>

                    <LogoUploadField
                        label={t('partnersDialog.logoLabel')}
                        file={logoFile}
                        displayUrl={displayUrl}
                        errorText={uploadError ?? errorFor("logo")}
                        required={!isEdit}
                        onFileChange={(file) => { setLogoFile(file); setUploadError(null); }}
                        onReject={setUploadError}
                    />

                    {displayUrl && (
                        <Stack gap={4}>
                            <LogoPlateField
                                name={name || t('partnersDialog.logoLabel')}
                                url={displayUrl}
                                plate={logoPlate}
                                onPlateChange={setLogoPlate}
                                where={{ label: t('footerEntryDialog.whereLabel'), hint: t('footerEntryDialog.whereHint') }}
                            />
                            <LogoInkReadout ink={logoFacts?.ink} />
                        </Stack>
                    )}

                    <FormField label={t('footerEntryDialog.websiteLabel')} errorText={errorFor("website")}>
                        <Input
                            value={website}
                            onChange={(e) => setWebsite(e.target.value)}
                            onBlur={() => touch("website")}
                            placeholder={t('footerEntryDialog.websitePlaceholder')}
                            inputMode="url"
                        />
                    </FormField>
                </>
            )}
        </FormDialog>
    );
}
