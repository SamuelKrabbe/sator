import {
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
    Separator,
    NativeSelect,
} from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { LuX, LuImageOff, LuRefreshCw } from "react-icons/lu";
import { type PartnerBrand, type PartnerResponse, type DefaultBrsBrandInfo } from "@/features/partners";
import { useImageURL } from "@/features/images";
import { StandardsSection } from "@/features/standards";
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
    can_sell_brs?: boolean;
    is_default_brs_brand?: boolean;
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
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [isInitializing, setIsInitializing] = useState(true);
    const [isSuggestingCode, setIsSuggestingCode] = useState(false);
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

    // Mirrors the database's default_brs_brand_must_sell_brs check
    // constraint client-side, so unchecking the license never leaves the
    // default toggle in a state the backend would reject.
    const handleCanSellBrsChange = useCallback((checked: boolean) => {
        setCanSellBrs(checked);
        if (!checked) setIsDefaultBrsBrand(false);
    }, []);

    const displayUrl = previewUrl ?? existingLogoUrl;

    const isValid =
        form.name.trim() !== "" &&
        form.code.length === 4 &&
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
                can_sell_brs: canSellBrs,
                is_default_brs_brand: isDefaultBrsBrand,
            });
            onClose();
            onChange();
        } finally {
            if (isMountedRef.current) setIsLoading(false);
        }
    }, [form, partnerId, logoFile, isValid, canSellBrs, isDefaultBrsBrand, onSubmit, onClose, onChange]);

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
                    borderRadius="2xl"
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
                                <Field.Root>
                                    <Field.Label>{t('partnersBrandFormDialog.partnerLabel')}</Field.Label>
                                    <NativeSelect.Root disabled={isEdit}>
                                        <NativeSelect.Field
                                            value={partnerId}
                                            onChange={(e) => setPartnerId(e.target.value)}
                                        >
                                            <option value="" disabled>—</option>
                                            {partners.map((p) => (
                                                <option key={p.id} value={p.id}>{p.name}</option>
                                            ))}
                                        </NativeSelect.Field>
                                        <NativeSelect.Indicator />
                                    </NativeSelect.Root>
                                </Field.Root>
                            </Skeleton>

                            <Skeleton loading={isInitializing}>
                                <Field.Root>
                                    <Field.Label>{t('partnersBrandFormDialog.nameLabel')}</Field.Label>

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
                                </Field.Root>
                            </Skeleton>

                            <Skeleton loading={isInitializing}>
                                <HStack align="end">
                                    <Field.Root invalid={!!codeError} flex="1">
                                        <Field.Label>
                                            {t('partnersBrandFormDialog.codeLabel')}
                                        </Field.Label>

                                        <Input
                                            value={form.code}
                                            onChange={handleCodeChange}
                                            placeholder="0000"
                                            inputMode="numeric"
                                            maxLength={4}
                                            letterSpacing="0.3em"
                                            fontFamily="mono"
                                        />

                                        {codeError && (
                                            <Field.ErrorText fontSize="xs">
                                                {codeError}
                                            </Field.ErrorText>
                                        )}
                                    </Field.Root>

                                    <IconButton
                                        aria-label={t('partnersBrandFormDialog.codeGenerateAria')}
                                        variant="ghost"
                                        colorPalette="pasture"
                                        size="sm"
                                        onClick={handleSuggestCode}
                                        loading={isSuggestingCode}
                                        color={{ _light: "pasture.600", _dark: "pasture.400" }}
                                        _hover={{ bg: { _light: "pasture.100", _dark: "pasture.800" } }}
                                    >
                                        <LuRefreshCw />
                                    </IconButton>
                                </HStack>
                            </Skeleton>

                            <Skeleton loading={isInitializing}>
                                <Field.Root invalid={!!uploadError}>
                                    <Field.Label>{t('partnersBrandFormDialog.logoLabel')}</Field.Label>

                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/png,image/svg+xml,image/webp,image/jpeg"
                                        style={{ display: "none" }}
                                        onChange={handleFileChange}
                                    />

                                    <Box
                                        border="2px dashed"
                                        borderColor={
                                            uploadError
                                                ? { _light: "red.300", _dark: "red.600" }
                                                : displayUrl
                                                  ? { _light: "pasture.300", _dark: "pasture.600" }
                                                  : "border"
                                        }
                                        borderRadius="xl"
                                        p={4}
                                        cursor="pointer"
                                        onClick={() => fileInputRef.current?.click()}
                                        _hover={{
                                            borderColor: { _light: "pasture.400", _dark: "pasture.500" },
                                            bg: { _light: "pasture.50/30", _dark: "pasture.900/30" },
                                        }}
                                        transition="all 0.15s"
                                        display="flex"
                                        alignItems="center"
                                        gap={4}
                                    >
                                        <Box
                                            w="56px"
                                            h="56px"
                                            flexShrink={0}
                                            borderRadius="lg"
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
                                                <Icon color={{ _light: "gray.300", _dark: "gray.600" }} boxSize={5}>
                                                    <LuImageOff />
                                                </Icon>
                                            )}
                                        </Box>

                                        <Box flex="1">
                                            <Text fontSize="sm" fontWeight="500" color="text">
                                                {logoFile
                                                    ? t('partnersDialog.logoNewSelected')
                                                    : displayUrl
                                                      ? t('partnersDialog.logoChange')
                                                      : t('partnersDialog.logoUpload')}
                                            </Text>

                                            <Text fontSize="xs" color="muted">
                                                {t('partnersDialog.logoHint')}
                                            </Text>
                                        </Box>

                                        {logoFile && (
                                            <Icon
                                                boxSize={4}
                                                color="muted"
                                                flexShrink={0}
                                                onClick={handleRemoveLogo}
                                                _hover={{ color: { _light: "red.500", _dark: "red.400" } }}
                                                cursor="pointer"
                                            >
                                                <LuX />
                                            </Icon>
                                        )}
                                    </Box>

                                    {uploadError && (
                                        <Field.ErrorText fontSize="xs">
                                            {uploadError}
                                        </Field.ErrorText>
                                    )}
                                </Field.Root>
                            </Skeleton>

                            <Skeleton loading={isInitializing}>
                                <Field.Root>
                                    <Checkbox.Root
                                        checked={canSellBrs}
                                        onCheckedChange={(e) => handleCanSellBrsChange(e.checked === true)}
                                        alignItems="flex-start"
                                    >
                                        <Checkbox.HiddenInput />
                                        <Checkbox.Control
                                            mt={0.5}
                                            borderColor="border"
                                            _checked={{
                                                bg: { _light: "pasture.600", _dark: "pasture.400" },
                                                borderColor: { _light: "pasture.600", _dark: "pasture.400" },
                                                color: { _light: "white", _dark: "gray.900" },
                                            }}
                                        />
                                        <Checkbox.Label fontSize="sm" color="text">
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
                                            _checked={{
                                                bg: { _light: "pasture.600", _dark: "pasture.400" },
                                            }}
                                        >
                                            <Switch.Thumb />
                                        </Switch.Control>
                                        <Switch.Label fontSize="sm" color="text">
                                            {t('partnersBrandFormDialog.isDefaultBrsBrandLabel')}
                                        </Switch.Label>
                                    </Switch.Root>

                                    {defaultBrsBrandInfo && defaultBrsBrandInfo.id !== brand?.id && (
                                        <Text fontSize="xs" color="muted" mt={1}>
                                            {t('partnersBrandFormDialog.isDefaultBrsBrandHint', {
                                                brand: defaultBrsBrandInfo.name,
                                            })}
                                        </Text>
                                    )}
                                </Field.Root>
                            </Skeleton>

                            {isEdit && brand && (
                                <>
                                    <Separator borderColor="border" />
                                    <StandardsSection brandId={brand.id} />
                                </>
                            )}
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
                            color={{ _light: "white", _dark: "gray.900" }}
                            _hover={{ bg: "primaryHover" }}
                            onClick={handleSubmit}
                            loading={isLoading}
                            disabled={isInitializing || !isValid}
                        >
                            {isEdit ? t('partnersBrandFormDialog.saveButton') : t('partnersBrandFormDialog.addConfirmButton')}
                        </Button>
                    </Dialog.Footer>

                    <Dialog.CloseTrigger />
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root>
    );
}
