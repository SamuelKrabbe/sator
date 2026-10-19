import {
    Box,
    Button,
    CloseButton,
    Dialog,
    Icon,
    Image,
    Input,
    Portal,
    RadioGroup,
    Stack,
    Text,
} from "@chakra-ui/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MdClose, MdHideImage } from "react-icons/md";
import { FormField } from "@/components/common";
import { LogoInkReadout, LogoPlateField } from "@/components/common/logoArtwork";
import { useLogoFacts } from "@/components/common/logoInk";
import { AppCombobox } from "@/components/ui";
import { useImageURL } from "@/features/images";
import type { PartnerResponse } from "@/features/partners";
import { useLanguage } from "@/i18n";
import type { LogoPlate } from "@/utils/logoPlate";
import type { CreateFooterEntryRequest, FooterEntry, UpdateFooterEntryRequest } from "../types";

const MAX_LOGO_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = ["image/png", "image/svg+xml", "image/webp", "image/jpeg"];

type Kind = "partner" | "own";

interface Props {
    open: boolean;
    onClose: () => void;
    /** Present to edit an own entry; absent to add one. */
    entry?: FooterEntry | null;
    /** Partners not in the footer yet — the only ones the API would accept. */
    partners: PartnerResponse[];
    onSubmit: (data: CreateFooterEntryRequest | UpdateFooterEntryRequest) => Promise<void>;
}

// The API answers a bare host with a 400 and no code, so catch it here.
function isWebsiteValid(value: string): boolean {
    return value === "" || /^https?:\/\/\S+\.\S+/.test(value);
}

export function FooterEntryDialog({ open, onClose, entry, partners, onSubmit }: Props) {
    const { t } = useLanguage();
    const isEdit = !!entry;
    const fileInputRef = useRef<HTMLInputElement>(null);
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

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    // Seeded on open only: an SSE refetch while the form is open must not wipe what is typed.
    useEffect(() => {
        if (!open) return;
        setKind(!entry && partners.length > 0 ? "partner" : "own");
        setPartnerId("");
        setName(entry?.name ?? "");
        setWebsite(entry?.website_url ?? "");
        setLogoFile(null);
        setLogoPlate(entry?.logo_plate ?? "light");
        setUploadError(null);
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

    const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (fileInputRef.current) fileInputRef.current.value = "";
        if (!file) return;
        if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
            setUploadError(t('profile.avatarInvalidFormat'));
            return;
        }
        if (file.size > MAX_LOGO_SIZE_BYTES) {
            setUploadError(t('profile.avatarTooLarge'));
            return;
        }
        setUploadError(null);
        setLogoFile(file);
    }, [t]);

    const displayUrl = previewUrl ?? existingLogoUrl ?? null;
    const logoFacts = useLogoFacts(kind === "own" ? displayUrl : null);

    const trimmedWebsite = website.trim();
    const websiteError = isWebsiteValid(trimmedWebsite) ? null : t('footerEntryDialog.websiteError');

    const canSubmit = kind === "partner"
        ? partnerId !== ""
        : name.trim() !== "" && !websiteError && (isEdit || !!logoFile);

    const handleSubmit = useCallback(async () => {
        let data: CreateFooterEntryRequest | UpdateFooterEntryRequest;
        if (kind === "partner") {
            data = { partner_id: partnerId };
        } else if (isEdit) {
            // An empty site is sent as a clear, so removing it in the form removes it.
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
            // The page has toasted; the dialog stays open so the input survives.
        } finally {
            if (isMountedRef.current) setIsLoading(false);
        }
    }, [kind, partnerId, isEdit, name, trimmedWebsite, logoPlate, logoFile, onSubmit, onClose]);

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Portal>
                <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                    <Dialog.Backdrop />
                    <Dialog.Content borderRadius="surface" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto">
                        <Dialog.Header>
                            <Dialog.Title>{isEdit ? t('footerEntryDialog.editTitle') : t('footerEntryDialog.addTitle')}</Dialog.Title>
                        </Dialog.Header>
                        <Dialog.Body>
                            <Stack gap={4}>
                                {!isEdit && (
                                    <FormField label={t('footerEntryDialog.kindLabel')}>
                                        <RadioGroup.Root value={kind} onValueChange={(e) => setKind(e.value as Kind)}>
                                            <Stack gap={2}>
                                                <RadioGroup.Item value="partner" disabled={partners.length === 0}>
                                                    <RadioGroup.ItemHiddenInput />
                                                    <RadioGroup.ItemIndicator />
                                                    <RadioGroup.ItemText>{t('footerEntryDialog.kindPartner')}</RadioGroup.ItemText>
                                                </RadioGroup.Item>
                                                <RadioGroup.Item value="own">
                                                    <RadioGroup.ItemHiddenInput />
                                                    <RadioGroup.ItemIndicator />
                                                    <RadioGroup.ItemText>{t('footerEntryDialog.kindOwn')}</RadioGroup.ItemText>
                                                </RadioGroup.Item>
                                            </Stack>
                                        </RadioGroup.Root>
                                    </FormField>
                                )}

                                {kind === "partner" ? (
                                    <FormField
                                        label={t('footerEntryDialog.partnerLabel')}
                                        helpText={partners.length === 0 ? t('footerEntryDialog.noPartnersHint') : t('footerEntryDialog.partnerHint')}
                                    >
                                        <AppCombobox
                                            w="full"
                                            value={partnerId}
                                            onValueChange={setPartnerId}
                                            options={partnerOptions}
                                            noMatchText={t('common.noMatch')}
                                            placeholder={t('footerEntryDialog.partnerPlaceholder')}
                                            label={t('footerEntryDialog.partnerLabel')}
                                        />
                                    </FormField>
                                ) : (
                                    <>
                                        <FormField label={t('footerEntryDialog.nameLabel')}>
                                            <Input
                                                value={name}
                                                onChange={(e) => setName(e.target.value)}
                                                placeholder={t('footerEntryDialog.namePlaceholder')}
                                            />
                                        </FormField>

                                        <FormField label={t('partnersDialog.logoLabel')} errorText={uploadError ?? undefined}>
                                            <input
                                                ref={fileInputRef}
                                                type="file"
                                                accept={ALLOWED_LOGO_TYPES.join(",")}
                                                aria-label={t('partnersDialog.logoLabel')}
                                                style={{ display: "none" }}
                                                onChange={handleFileChange}
                                            />
                                            <Box
                                                as="button"
                                                w="full"
                                                textAlign="start"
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
                                                    w="56px" h="56px" flexShrink={0}
                                                    borderRadius="control" border="1px solid" borderColor="border"
                                                    bg="border" display="flex" alignItems="center" justifyContent="center"
                                                    overflow="hidden"
                                                >
                                                    {displayUrl ? (
                                                        <Image src={displayUrl} alt="" w="full" h="full" objectFit="contain" />
                                                    ) : (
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
                                                        onClick={(e) => { e.stopPropagation(); setLogoFile(null); }}
                                                        _hover={{ color: "danger" }}
                                                    >
                                                        <MdClose />
                                                    </Icon>
                                                )}
                                            </Box>
                                        </FormField>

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

                                        <FormField label={t('footerEntryDialog.websiteLabel')} errorText={websiteError ?? undefined}>
                                            <Input
                                                value={website}
                                                onChange={(e) => setWebsite(e.target.value)}
                                                placeholder={t('footerEntryDialog.websitePlaceholder')}
                                                inputMode="url"
                                            />
                                        </FormField>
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
                                color="onPrimary"
                                _hover={{ bg: "primaryHover" }}
                                onClick={handleSubmit}
                                loading={isLoading}
                                disabled={!canSubmit}
                            >
                                {isEdit ? t('common.save') : t('footerEntryDialog.addConfirm')}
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
