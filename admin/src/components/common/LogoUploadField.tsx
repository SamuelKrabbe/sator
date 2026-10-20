import { Box, chakra, Icon, IconButton, Image, Text, useFieldContext } from "@chakra-ui/react";
import { useRef, type ChangeEvent } from "react";
import { MdClose, MdHideImage } from "react-icons/md";
import { useLanguage } from "@/i18n";
import { FormField } from "./FormField";

const MAX_LOGO_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = ["image/png", "image/svg+xml", "image/webp", "image/jpeg"];

interface LogoUploadFieldProps {
    label: string;
    /** The newly picked, unsaved file; only it can be cleared. */
    file: File | null;
    /** What the preview shows: the picked file or the stored logo. */
    displayUrl: string | null;
    errorText?: string;
    required?: boolean;
    onFileChange: (file: File | null) => void;
    /** A file refused for its type or size, with the message to show. */
    onReject: (message: string) => void;
    onBlur?: () => void;
    inputTestId?: string;
}

// The three logo forms (partner, brand, footer) had drifted into three copies, one of them a
// div no keyboard could reach.
export function LogoUploadField({ label, errorText, required, ...rest }: LogoUploadFieldProps) {
    return (
        <FormField label={label} errorText={errorText} required={required}>
            <LogoPicker label={label} {...rest} />
        </FormField>
    );
}

function LogoPicker({
    label,
    file,
    displayUrl,
    onFileChange,
    onReject,
    onBlur,
    inputTestId,
}: Omit<LogoUploadFieldProps, "errorText" | "required">) {
    const { t } = useLanguage();
    const field = useFieldContext();
    const inputRef = useRef<HTMLInputElement>(null);
    const invalid = field?.invalid ?? false;

    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
        const picked = e.target.files?.[0];
        if (inputRef.current) inputRef.current.value = "";
        if (!picked) return;
        if (!ALLOWED_LOGO_TYPES.includes(picked.type)) {
            onReject(t('profile.avatarInvalidFormat'));
            return;
        }
        if (picked.size > MAX_LOGO_SIZE_BYTES) {
            onReject(t('profile.avatarTooLarge'));
            return;
        }
        onFileChange(picked);
    };

    return (
        <Box position="relative" w="full">
            <input
                ref={inputRef}
                type="file"
                data-testid={inputTestId}
                accept={ALLOWED_LOGO_TYPES.join(",")}
                aria-label={label}
                style={{ display: "none" }}
                onChange={handleChange}
            />
            <chakra.button
                type="button"
                w="full"
                textAlign="start"
                border="2px dashed"
                borderColor={invalid ? "danger" : displayUrl ? "primary" : "outline"}
                borderRadius="surface"
                p={4}
                // Clears the remove button, which sits over this end.
                pe={file ? 12 : 4}
                cursor="pointer"
                aria-invalid={invalid || undefined}
                aria-describedby={field?.ariaDescribedby}
                onClick={() => inputRef.current?.click()}
                onBlur={onBlur}
                _hover={{ borderColor: "primary", bg: "primaryContainer/30" }}
                _focusVisible={{ outline: "2px solid", outlineColor: "primary", outlineOffset: "2px" }}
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
                        // No semantic role matches this exact faint step; outlineVariant is the nearest.
                        <Icon color="outlineVariant" boxSize={5}>
                            <MdHideImage />
                        </Icon>
                    )}
                </Box>
                <Box flex="1" minW={0}>
                    <Text textStyle="body" color="text">
                        {file
                            ? t('partnersDialog.logoNewSelected')
                            : displayUrl
                                ? t('partnersDialog.logoChange')
                                : t('partnersDialog.logoUpload')}
                    </Text>
                    <Text textStyle="bodySm" color="muted">
                        {t('partnersDialog.logoHint')}
                    </Text>
                </Box>
            </chakra.button>
            {file && (
                <IconButton
                    aria-label={t('partnersDialog.logoClearAria')}
                    variant="ghost"
                    color="muted"
                    borderRadius="full"
                    size="sm"
                    h={12}
                    minW={12}
                    position="absolute"
                    top="50%"
                    insetEnd={1}
                    transform="translateY(-50%)"
                    _hover={{ color: "danger", bg: "border" }}
                    onClick={() => onFileChange(null)}
                >
                    <MdClose />
                </IconButton>
            )}
        </Box>
    );
}
