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
    HStack,
    IconButton,
    Skeleton,
    Checkbox,
    Switch,
} from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { MdClose, MdHideImage, MdRefresh } from "react-icons/md";
import { type PartnerBrand, type PartnerResponse, type DefaultBrsBrandInfo } from "@/features/partners";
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
    code: string;
}

const EMPTY_FORM: BrandFormData = {
    name: "",
    code: "",
};

export interface PartnerBrandSubmitData extends BrandFormData {
    partner_id: string;
    logo?: File;
    logo_plate?: LogoPlate;
    can_sell_brs?: boolean;
    is_default_brs_brand?: boolean;
    revoke_sessions?: boolean;
}

interface Props {
    open: boolean;
    brand?: PartnerBrand | null;
    partners: PartnerResponse[];
    defaultPartnerId?: string;
    onClose: () => void;
    onChange: () => void;
    onSubmit: (data: PartnerBrandSubmitData) => Promise<void>;
    onSuggestCode: () => Promise<string>;
    onGetDefaultBrsBrandInfo: () => Promise<DefaultBrsBrandInfo | null>;
}

export function PartnerBrandFormDialog({
    open,
    brand,
    partners,
    defaultPartnerId,
    onClose,
    onChange,
    onSubmit,
    onSuggestCode,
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
    const [isInitializing, setIsInitializing] = useState(true);
    const [isSuggestingCode, setIsSuggestingCode] = useState(false);
    // Defaults to revoking: a code rotated because it leaked must not leave the
    // old sessions alive just because nobody touched this box.
    const [revokeOnCodeChange, setRevokeOnCodeChange] = useState(true);
    const [isLoading, setIsLoading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [codeError, setCodeError] = useState<string | null>(null);
    const [canSellBrs, setCanSellBrs] = useState(false);
    const [isDefaultBrsBrand, setIsDefaultBrsBrand] = useState(false);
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
        setCodeError(null);
        setLogoFile(null);
        setLogoPlate(brand?.logo_plate ?? "light");
        setDefaultBrsBrandInfo(null);
        setPartnerId(brand ? brand.partner_id : (defaultPartnerId ?? ""));

        if (brand) {
            setForm({
                name: brand.name,
                code: brand.code,
            });
            setCanSellBrs(brand.can_sell_brs);
            setIsDefaultBrsBrand(brand.is_default_brs_brand);
            setIsInitializing(false);

            // Supplementary hint only — never blocks the skeleton, since the
            // rest of the form is already usable without it.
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
        setIsInitializing(true);

        // Supplementary hint only — never blocks the skeleton, since the
        // rest of the form is already usable without it.
        onGetDefaultBrsBrandInfo()
            .then((info) => {
                if (!isMountedRef.current) return;
                setDefaultBrsBrandInfo(info);
            })
            .catch(() => {
                if (!isMountedRef.current) return;
                setDefaultBrsBrandInfo(null);
            });

        onSuggestCode()
            .then((code) => {
                if (!isMountedRef.current) return;
                setForm((prev) => ({ ...prev, code }));
            })
            .catch(() => {
                if (!isMountedRef.current) return;
                setCodeError(t('partnersBrandFormDialog.codeGenerateError'));
            })
            .finally(() => {
                if (!isMountedRef.current) return;
                setIsInitializing(false);
            });
    }, [brand, open, onSuggestCode, onGetDefaultBrsBrandInfo, t, defaultPartnerId]);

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

    const handleSuggestCode = useCallback(async () => {
        setIsSuggestingCode(true);

        try {
            const code = await onSuggestCode();
            if (!isMountedRef.current) return;

            setForm((prev) => ({ ...prev, code }));
            setCodeError(null);
        } catch {
            if (isMountedRef.current) {
                setCodeError(t('partnersBrandFormDialog.codeGenerateError'));
            }
        } finally {
            if (isMountedRef.current) setIsSuggestingCode(false);
        }
    }, [onSuggestCode, t]);

    const handleCodeChange = useCallback(
        (e: React.ChangeEvent<HTMLInputElement>) => {
            const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 4);

            setForm((prev) => ({ ...prev, code: digitsOnly }));
            setCodeError(
                digitsOnly.length > 0 && digitsOnly.length < 4
                    ? t('partnersBrandFormDialog.codeDigitsError')
                    : null
            );
        },
        [t]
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
        form.code.length === 4 &&
        partnerId !== "" &&
        (isEdit || !!logoFile);

    // Only an actual rotation raises the question; retyping the same code is not one.
    const codeIsChanging = !!brand && form.code.length === 4 && form.code !== brand.code;

    const handleSubmit = useCallback(async () => {
        if (!isValid) return;

        setIsLoading(true);

        try {
            await onSubmit({
                ...form,
                partner_id: partnerId,
                logo: logoFile ?? undefined,
                logo_plate: logoPlate,
                can_sell_brs: canSellBrs,
                is_default_brs_brand: isDefaultBrsBrand,
                ...(codeIsChanging ? { revoke_sessions: revokeOnCodeChange } : {}),
            });
            onClose();
            onChange();
        } finally {
            if (isMountedRef.current) setIsLoading(false);
        }
    }, [form, partnerId, logoFile, logoPlate, isValid, canSellBrs, isDefaultBrsBrand, codeIsChanging, revokeOnCodeChange, onSubmit, onClose, onChange]);

    return (
        <Dialog.Root
            open={open}
            onOpenChange={({ open }) => !open && onClose()}
            closeOnInteractOutside={false}
        >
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
                            <Skeleton loading={isInitializing}>
                                <FormField label={t('partnersBrandFormDialog.partnerLabel')}>
                                    <AppSelect
                                        w="full"
                                        disabled={isEdit}
                                        label={t('partnersBrandFormDialog.partnerLabel')}
                                        placeholder="—"
                                        value={partnerId}
                                        onValueChange={setPartnerId}
                                        options={partners.map((p) => ({ value: p.id, label: p.name }))}
                                    />
                                </FormField>
                            </Skeleton>

                            <Skeleton loading={isInitializing}>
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
                            </Skeleton>

                            <Skeleton loading={isInitializing}>
                                <HStack align="end">
                                    {/* FormField has no style passthrough, so the flex="1" that
                                        keeps this field beside the generate button lives on a
                                        wrapping Box instead. */}
                                    <Box flex="1">
                                        <FormField
                                            label={t('partnersBrandFormDialog.codeLabel')}
                                            errorText={codeError ?? undefined}
                                        >
                                            <Input
                                                value={form.code}
                                                onChange={handleCodeChange}
                                                placeholder="0000"
                                                inputMode="numeric"
                                                maxLength={4}
                                                fontFamily="mono"
                                            />
                                        </FormField>
                                    </Box>

                                    <IconButton
                                        aria-label={t('partnersBrandFormDialog.codeGenerateAria')}
                                        variant="ghost"
                                        size="sm"
                                        onClick={handleSuggestCode}
                                        loading={isSuggestingCode}
                                        color="primary"
                                        _hover={{ bg: "primaryContainer" }}
                                    >
                                        <MdRefresh />
                                    </IconButton>
                                </HStack>
                            </Skeleton>

                            {codeIsChanging && (
                                <Field.Root>
                                    <Checkbox.Root
                                        checked={revokeOnCodeChange}
                                        onCheckedChange={(e) => setRevokeOnCodeChange(e.checked === true)}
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
                                            {t('partnersBrandFormDialog.revokeOnCodeChangeLabel')}
                                        </Checkbox.Label>
                                    </Checkbox.Root>
                                    <Field.HelperText textStyle="bodySm" color="muted">
                                        {t('partnersBrandFormDialog.revokeOnCodeChangeHelp')}
                                    </Field.HelperText>
                                </Field.Root>
                            )}

                            <Skeleton loading={isInitializing}>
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
                            </Skeleton>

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

                            <Skeleton loading={isInitializing}>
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
                            </Skeleton>

                            <Skeleton loading={isInitializing}>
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
                            </Skeleton>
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
                            disabled={isInitializing || !isValid}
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
        </Dialog.Root>
    );
}
