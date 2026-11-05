import { Input, Stack, Textarea } from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { type PartnerResponse } from "@/features/partners";
import { useImageURL } from "@/features/images";
import { FormDialog, FormField, useFieldErrors } from "@/components/common";
import { LogoUploadField } from "@/components/common/LogoUploadField";
import { LogoInkReadout, LogoPlateField } from "@/components/common/logoArtwork";
import { useLogoFacts } from "@/components/common/logoInk";
import type { LogoPlate } from "@/utils/logoPlate";
import { toSlug } from "@/utils/slug";
import { isWebsiteUrl } from "@/utils/formRules";
import { useLanguage } from "@/i18n";

const EMPTY_FORM: PartnerFormData = {
    name: "",
    slug: "",
    website_url: "",
    description: "",
};

interface PartnerFormData {
    name: string;
    slug: string;
    website_url: string;
    description: string;
}

export interface PartnerSubmitData extends PartnerFormData {
    logo?: File;
    logo_plate?: LogoPlate;
}

interface Props {
    open: boolean;
    onClose: () => void;
    onSubmit: (data: PartnerSubmitData) => Promise<void>;
    partner?: PartnerResponse | null;
}

export function PartnerDialog({ open, onClose, onSubmit, partner }: Props) {
    const { t } = useLanguage();
    const isEdit = !!partner;
    const isMountedRef = useRef(false);

    const [form, setForm] = useState<PartnerFormData>(EMPTY_FORM);
    const [logoFile, setLogoFile] = useState<File | null>(null);
    const [logoPlate, setLogoPlate] = useState<LogoPlate>("light");
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);

    // Resolve por URL pré-assinada o logo já gravado (edição); um arquivo recém-escolhido e não
    // enviado tem prévia local.
    const { url: existingLogoUrl } = useImageURL(partner?.logo_image_id);

    const displayUrl = previewUrl ?? existingLogoUrl ?? null;
    const logoFacts = useLogoFacts(displayUrl);

    // Um nome só de símbolos ou emoji gera slug vazio com o campo preenchido; pega isso antes do servidor.
    const slugError =
        !isEdit && form.name.trim() !== "" && form.slug.trim() === ""
            ? t('partnersDialog.slugError')
            : null;

    const { errorFor, touch, reset, validate } = useFieldErrors({
        name: form.name.trim() === "" ? t('common.requiredError') : slugError,
        logo: !isEdit && !logoFile ? t('partners.logoRequiredError') : null,
        website: isWebsiteUrl(form.website_url.trim()) ? null : t('footerEntryDialog.websiteError'),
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
        setLogoPlate(partner?.logo_plate ?? "light");

        if (partner) {
            setForm({
                name: partner.name,
                slug: partner.slug,
                website_url: partner.website_url ?? "",
                description: partner.description ?? "",
            });
        } else {
            setForm(EMPTY_FORM);
        }
    }, [partner, open, reset]);

    // Object URL local para a prévia do arquivo escolhido, revogada sempre que é trocada ou limpa,
    // para não vazar.
    useEffect(() => {
        if (!logoFile) {
            setPreviewUrl(null);
            return;
        }
        const url = URL.createObjectURL(logoFile);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [logoFile]);

    const set = useCallback(
        (field: keyof PartnerFormData) =>
            (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                setForm((prev) => ({ ...prev, [field]: e.target.value })),
        []
    );

    const handleNameChange = useCallback(
        (e: React.ChangeEvent<HTMLInputElement>) => {
            const name = e.target.value;
            setForm((prev) => ({
                ...prev,
                name,
                // Na edição mantém o slug original para não quebrar referências existentes.
                ...(!isEdit && { slug: toSlug(name) }),
            }));
        },
        [isEdit]
    );

    const handleSubmit = useCallback(async () => {
        if (!validate()) return false;
        setIsLoading(true);
        try {
            await onSubmit({ ...form, website_url: form.website_url.trim(), logo: logoFile ?? undefined, logo_plate: logoPlate });
            onClose();
        } catch {
            // O grid já mostrou o toast; o diálogo fica aberto para o que foi digitado sobreviver.
        } finally {
            if (isMountedRef.current) setIsLoading(false);
        }
    }, [validate, form, logoFile, logoPlate, onSubmit, onClose]);

    return (
        <FormDialog
            open={open}
            onClose={onClose}
            title={isEdit ? t('partnersDialog.editTitle') : t('partnersDialog.addTitle')}
            confirmLabel={isEdit ? t('partnersDialog.saveButton') : t('partnersDialog.addConfirmButton')}
            onSubmit={handleSubmit}
            isSubmitting={isLoading}
        >
            <FormField label={t('partnersDialog.nameLabel')} errorText={errorFor("name")} required>
                <Input
                    value={form.name}
                    onChange={handleNameChange}
                    onBlur={() => touch("name")}
                    placeholder={t('partnersDialog.namePlaceholder')}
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

            {/* Só quando há arte: placa sobre nada é chute. Um arquivo
                 local é same-origin, então sem CORS do bucket. */}
            {displayUrl && (
                <Stack gap={4}>
                    <LogoPlateField
                        name={form.name || t('partnersDialog.logoLabel')}
                        url={displayUrl}
                        plate={logoPlate}
                        onPlateChange={setLogoPlate}
                    />
                    <LogoInkReadout ink={logoFacts?.ink} />
                </Stack>
            )}

            <FormField label={t('partnersDialog.websiteLabel')} errorText={errorFor("website")}>
                <Input
                    value={form.website_url}
                    onChange={set("website_url")}
                    onBlur={() => touch("website")}
                    placeholder={t('partnersDialog.websitePlaceholder')}
                    inputMode="url"
                />
            </FormField>

            <FormField label={t('partnersDialog.descriptionLabel')}>
                <Textarea
                    value={form.description}
                    onChange={set("description")}
                    placeholder={t('partnersDialog.descriptionPlaceholder')}
                    rows={3}
                />
            </FormField>
        </FormDialog>
    );
}
