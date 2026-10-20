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

    // Resolves the already-persisted logo (edit mode) via a presigned URL;
    // a newly selected but unsubmitted file is previewed locally instead.
    const { url: existingLogoUrl } = useImageURL(partner?.logo_image_id);

    const displayUrl = previewUrl ?? existingLogoUrl ?? null;
    const logoFacts = useLogoFacts(displayUrl);

    // A name of only symbols or emoji derives an empty slug though the field is
    // non-empty — catch it before the server does.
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
                // In edit mode keep the original slug to avoid breaking existing references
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
            // The grid has already toasted; the dialog stays open so the input survives.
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

            {/* Only once there is artwork: a plate over nothing is a guess. A
                local file is same-origin, so no bucket CORS. */}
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
