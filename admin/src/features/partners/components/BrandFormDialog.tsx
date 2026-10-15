import {
    CloseButton,
    Dialog,
    Button,
    Input,
    Stack,
    Field,
    Box,
    Image,
    Text,
    Icon,
    Checkbox,
    Switch,
    Portal,
} from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { MdClose, MdHideImage } from "react-icons/md";
import { type Brand, type PartnerResponse, type DefaultBrsBrandInfo } from "@/features/partners";
import { useImageURL } from "@/features/images";
import { AppSelect } from "@/components/ui";
import { FormField } from "@/components/common";
import { LogoInkReadout, LogoPlateField } from "@/components/common/logoArtwork";
import { useLogoFacts } from "@/components/common/logoInk";
import type { LogoPlate } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";

const MAX_LOGO_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = ["image/png", "image/svg+xml", "image/webp", "image/jpeg"];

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
    const { t } = useLanguage();
    const isEdit = !!brand;
    const fileInputRef = useRef<HTMLInputElement>(null);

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
    }, [brand, open, onGetDefaultBrsBrandInfo, defaultPartnerId]);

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

    // Mirrors the default_brs_brand_must_sell_brs check constraint, so unchecking the
    // licence never leaves a state the backend rejects.
    const handleCanSellBrsChange = useCallback((checked: boolean) => {
        setCanSellBrs(checked);
        if (!checked) setIsDefaultBrsBrand(false);
    }, []);

    const displayUrl = previewUrl ?? existingLogoUrl;
    const logoFacts = useLogoFacts(displayUrl ?? null);

    const isValid =
        form.name.trim() !== "" &&
        partnerId !== "" &&
        (isEdit || !!logoFile);

    const handleSubmit = useCallback(async () => {
        if (!isValid) return;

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
    }, [form, partnerId, logoFile, logoPlate, isValid, canSellBrs, isDefaultBrsBrand, isEdit, onSubmit, onClose, onChange]);

    return (
        <Dialog.Root
            open={open}
            onOpenChange={({ open }) => !open && onClose()}
            closeOnInteractOutside={false}
        >
            <Portal>
                <Dialog.Positioner
                    overflowY="auto"
                    alignItems="flex-start"
                    py={4}
                >
                    <Dialog.Backdrop />

                    <Dialog.Content
                        borderRadius="surface"
                        p={2}
                        my="auto"
                        maxH="calc(100dvh - 2rem)"
                        overflowY="auto"
                    >
                        <Dialog.Header>
                            <Dialog.Title>
                                {isEdit ? t('partnersBrandFormDialog.editTitle') : t('partnersBrandFormDialog.addTitle')}
                            </Dialog.Title>
                        </Dialog.Header>

                        <Dialog.Body>
                            <Stack gap={4}>
                                <FormField label={t('partnersBrandFormDialog.partnerLabel')}>
                                    <AppSelect
                                        w="full"
                                        label={t('partnersBrandFormDialog.partnerLabel')}
                                        placeholder="—"
                                        value={partnerId}
                                        onValueChange={setPartnerId}
                                        options={partners.map((p) => ({ value: p.id, label: p.name }))}
                                    />
                                </FormField>

                                <FormField label={t('partnersBrandFormDialog.nameLabel')}>
                                    <Input
                                        value={form.name}
                                        onChange={(e) =>
                                            setForm((prev) => ({
                                                ...prev,
                                                name: e.target.value,
                                            }))
                                        }
                                        placeholder={t('partnersBrandFormDialog.namePlaceholder')}
                                    />
                                </FormField>

                                <FormField label={t('partnersBrandFormDialog.logoLabel')} errorText={uploadError ?? undefined}>
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        data-testid="brand-logo-input"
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
                                        <Box
                                            w="56px"
                                            h="56px"
                                            flexShrink={0}
                                            borderRadius="control"
                                            border="1px solid"
                                            borderColor="border"
                                            bg="border"
                                            display="flex"
                                            alignItems="center"
                                            justifyContent="center"
                                            overflow="hidden"
                                        >
                                            {displayUrl ? (
                                                <Image
                                                    src={displayUrl}
                                                    alt={t('partnersBrandFormDialog.logoLabel')}
                                                    w="full"
                                                    h="full"
                                                    objectFit="contain"
                                                />
                                            ) : (
                                                // No semantic role matches this exact faint step;
                                                // outlineVariant is the nearest.
                                                <Icon color="outlineVariant" boxSize={5}>
                                                    <MdHideImage />
                                                </Icon>
                                            )}
                                        </Box>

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
                                            borderColor="border"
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
                                    >
                                        <Switch.HiddenInput />
                                        <Switch.Control
                                            _checked={{ bg: "primary" }}
                                        >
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
                                disabled={!isValid}
                            >
                                {isEdit ? t('partnersBrandFormDialog.saveButton') : t('partnersBrandFormDialog.addConfirmButton')}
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
