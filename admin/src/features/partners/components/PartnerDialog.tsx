import {
    CloseButton,
    Dialog,
    Button,
    Input,
    Stack,
    Textarea,
    Box,
    Image,
    Text,
    Icon,
    Portal,
} from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { MdClose, MdHideImage } from "react-icons/md";
import { type PartnerResponse } from "@/features/partners";
import { useImageURL } from "@/features/images";
import { FormField } from "@/components/common";
import { LogoInkReadout, LogoPlateField } from "@/components/common/logoArtwork";
import { useLogoFacts } from "@/components/common/logoInk";
import type { LogoPlate } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";

const MAX_LOGO_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = ["image/png", "image/svg+xml", "image/webp", "image/jpeg"];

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

function toSlug(name: string): string {
    return name
        .toLowerCase()
        .trim()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "") // strip accents
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-");
}

export function PartnerDialog({ open, onClose, onSubmit, partner }: Props) {
    const { t } = useLanguage();
    const isEdit = !!partner;
    const fileInputRef = useRef<HTMLInputElement>(null);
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

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        if (!open) return;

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
    }, [partner, open]);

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

    const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
            setUploadError(t('profile.avatarInvalidFormat'));
            if (fileInputRef.current) fileInputRef.current.value = "";
            return;
        }
        if (file.size > MAX_LOGO_SIZE_BYTES) {
            setUploadError(t('profile.avatarTooLarge'));
            if (fileInputRef.current) fileInputRef.current.value = "";
            return;
        }

        setUploadError(null);
        setLogoFile(file);
        if (fileInputRef.current) fileInputRef.current.value = "";
    }, [t]);

    const handleRemoveLogo = useCallback((e: React.MouseEvent) => {
        e.stopPropagation();
        setLogoFile(null);
    }, []);

    const handleSubmit = useCallback(async () => {
        setIsLoading(true);
        try {
            await onSubmit({ ...form, logo: logoFile ?? undefined, logo_plate: logoPlate });
            onClose();
        } finally {
            if (isMountedRef.current) setIsLoading(false);
        }
    }, [form, logoFile, logoPlate, onSubmit, onClose]);

    const displayUrl = previewUrl ?? existingLogoUrl;
    const logoFacts = useLogoFacts(displayUrl ?? null);

    // A name of only symbols or emoji derives an empty slug though the field is
    // non-empty — catch it before the server does.
    const slugError =
        !isEdit && form.name.trim() !== "" && form.slug.trim() === ""
            ? t('partnersDialog.slugError')
            : null;

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Portal>
                <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                    <Dialog.Backdrop />
                    <Dialog.Content borderRadius="surface" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto">
                        <Dialog.Header>
                            <Dialog.Title>{isEdit ? t('partnersDialog.editTitle') : t('partnersDialog.addTitle')}</Dialog.Title>
                        </Dialog.Header>
                        <Dialog.Body>
                            <Stack gap={4}>
                                <FormField label={t('partnersDialog.nameLabel')} errorText={slugError ?? undefined}>
                                    <Input
                                        value={form.name}
                                        onChange={handleNameChange}
                                        placeholder={t('partnersDialog.namePlaceholder')}
                                    />
                                </FormField>

                                {/* Logo upload */}
                                <FormField label={t('partnersDialog.logoLabel')} errorText={uploadError ?? undefined}>
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/png,image/svg+xml,image/webp,image/jpeg"
                                        style={{ display: "none" }}
                                        onChange={handleFileChange}
                                    />

                                    <Box
                                        border="2px dashed"
                                        borderColor={uploadError ? "danger" : displayUrl ? "primary" : "border"}
                                        borderRadius="surface"
                                        p={4}
                                        cursor="pointer"
                                        onClick={() => fileInputRef.current?.click()}
                                        _hover={{ borderColor: "primary", bg: "primaryContainer/30" }}
                                        transition="all 0.15s"
                                        display="flex"
                                        alignItems="center"
                                        gap={4}
                                    >
                                        {/* Preview */}
                                        <Box
                                            w="56px" h="56px" flexShrink={0}
                                            borderRadius="control" border="1px solid" borderColor="border"
                                            bg="border" display="flex" alignItems="center" justifyContent="center"
                                            overflow="hidden"
                                        >
                                            {displayUrl ? (
                                                <Image
                                                    src={displayUrl}
                                                    alt={t('partnersDialog.logoLabel')}
                                                    w="full" h="full" objectFit="contain"
                                                />
                                            ) : (
                                                // No semantic role matches this exact faint step;
                                                // outlineVariant is the nearest.
                                                <Icon color="outlineVariant" boxSize={5}>
                                                    <MdHideImage />
                                                </Icon>
                                            )}
                                        </Box>

                                        {/* Label */}
                                        <Box flex="1">
                                            <Text textStyle="body" color="text">
                                                {logoFile
                                                    ? t('partnersDialog.logoNewSelected')
                                                    : displayUrl
                                                        ? t('partnersDialog.logoChange')
                                                        : t('partnersDialog.logoUpload')}
                                            </Text>
                                            <Text textStyle="bodySm" color="muted">
                                                {t('partnersDialog.logoHint')}
                                            </Text>
                                        </Box>

                                        {/* Clear (only the newly-selected, unsaved file) */}
                                        {logoFile && (
                                            <Icon
                                                boxSize={4}
                                                color="muted"
                                                flexShrink={0}
                                                onClick={handleRemoveLogo}
                                                _hover={{ color: "danger" }}
                                                cursor="pointer"
                                            >
                                                <MdClose />
                                            </Icon>
                                        )}
                                    </Box>
                                </FormField>

                                {/* Only once there is artwork: a light/dark choice with
                                    nothing on screen is a guess. A local file measures
                                    same-origin, so the numbers need no bucket CORS here. */}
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

                                <FormField label={t('partnersDialog.websiteLabel')}>
                                    <Input
                                        value={form.website_url}
                                        onChange={set("website_url")}
                                        placeholder={t('partnersDialog.websitePlaceholder')}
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
                            </Stack>
                        </Dialog.Body>

                        <Dialog.Footer gap={3}>
                            <Button
                                variant="ghost"
                                color="muted"
                                _hover={{ bg: "border", color: "text" }}
                                onClick={onClose}
                                disabled={isLoading}
                            >
                                {t('common.cancel')}
                            </Button>
                            <Button
                                bg="primary"
                                color="onPrimary"
                                _hover={{ bg: "primaryHover" }}
                                onClick={handleSubmit}
                                loading={isLoading}
                                disabled={!form.name || !!slugError || (!isEdit && !logoFile)}
                            >
                                {isEdit ? t('partnersDialog.saveButton') : t('partnersDialog.addConfirmButton')}
                            </Button>
                        </Dialog.Footer>
                        <Dialog.CloseTrigger asChild>
                            <CloseButton size="sm" variant="ghost" aria-label={t('common.close')}
                                disabled={isLoading} />
                        </Dialog.CloseTrigger>
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    );
}
