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
} from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { LuX, LuImageOff, LuRefreshCw } from "react-icons/lu";
import { type PartnerBrand } from "@/features/partners";
import { useImageURL } from "@/features/images";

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
    logo?: File;
}

interface Props {
    open: boolean;
    brand?: PartnerBrand | null;
    onClose: () => void;
    onChange: () => void;
    onSubmit: (data: PartnerBrandSubmitData) => Promise<void>;
    onSuggestCode: () => Promise<string>;
}

export function PartnerBrandFormDialog({
    open,
    brand,
    onClose,
    onChange,
    onSubmit,
    onSuggestCode,
}: Props) {
    const isEdit = !!brand;
    const fileInputRef = useRef<HTMLInputElement>(null);

    const isMountedRef = useRef(false);

    const [form, setForm] = useState<BrandFormData>(EMPTY_FORM);
    const [logoFile, setLogoFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [isInitializing, setIsInitializing] = useState(true);
    const [isSuggestingCode, setIsSuggestingCode] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [codeError, setCodeError] = useState<string | null>(null);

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

        if (brand) {
            setForm({
                name: brand.name,
                code: brand.code,
            });
            setIsInitializing(false);
            return;
        }

        setForm(EMPTY_FORM);
        setIsInitializing(true);

        onSuggestCode()
            .then((code) => {
                if (!isMountedRef.current) return;
                setForm((prev) => ({ ...prev, code }));
            })
            .catch(() => {
                if (!isMountedRef.current) return;
                setCodeError("Não foi possível gerar um código.");
            })
            .finally(() => {
                if (!isMountedRef.current) return;
                setIsInitializing(false);
            });
    }, [brand, open, onSuggestCode]);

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
                setCodeError("Não foi possível gerar um código.");
            }
        } finally {
            if (isMountedRef.current) setIsSuggestingCode(false);
        }
    }, [onSuggestCode]);

    const handleCodeChange = useCallback(
        (e: React.ChangeEvent<HTMLInputElement>) => {
            const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 4);

            setForm((prev) => ({ ...prev, code: digitsOnly }));
            setCodeError(
                digitsOnly.length > 0 && digitsOnly.length < 4
                    ? "O código deve ter 4 dígitos."
                    : null
            );
        },
        []
    );

    const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
            setUploadError("Formato inválido. Use PNG, SVG, WebP ou JPG.");
            if (fileInputRef.current) fileInputRef.current.value = "";
            return;
        }

        if (file.size > MAX_LOGO_SIZE_BYTES) {
            setUploadError("Arquivo muito grande. Máximo 5MB.");
            if (fileInputRef.current) fileInputRef.current.value = "";
            return;
        }

        setUploadError(null);
        setLogoFile(file);
        if (fileInputRef.current) fileInputRef.current.value = "";
    }, []);

    const handleRemoveLogo = useCallback((e: React.MouseEvent) => {
        e.stopPropagation();
        setLogoFile(null);
    }, []);

    const displayUrl = previewUrl ?? existingLogoUrl;

    const isValid =
        form.name.trim() !== "" &&
        form.code.length === 4 &&
        (isEdit || !!logoFile);

    const handleSubmit = useCallback(async () => {
        if (!isValid) return;

        setIsLoading(true);

        try {
            await onSubmit({ ...form, logo: logoFile ?? undefined });
            onClose();
            onChange();
        } finally {
            if (isMountedRef.current) setIsLoading(false);
        }
    }, [form, logoFile, isValid, onSubmit, onClose, onChange]);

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
                            {isEdit ? "Editar marca" : "Adicionar marca"}
                        </Dialog.Title>
                    </Dialog.Header>

                    <Dialog.Body>
                        <Stack gap={4}>
                            <Skeleton loading={isInitializing}>
                                <Field.Root>
                                    <Field.Label>Nome</Field.Label>

                                    <Input
                                        value={form.name}
                                        onChange={(e) =>
                                            setForm((prev) => ({
                                                ...prev,
                                                name: e.target.value,
                                            }))
                                        }
                                        placeholder="Nome da marca"
                                    />
                                </Field.Root>
                            </Skeleton>

                            <Skeleton loading={isInitializing}>
                                <HStack align="end">
                                    <Field.Root invalid={!!codeError} flex="1">
                                        <Field.Label>
                                            Código de login (4 dígitos)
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
                                        aria-label="Gerar novo código"
                                        variant="ghost"
                                        colorPalette="pasture"
                                        size="sm"
                                        onClick={handleSuggestCode}
                                        loading={isSuggestingCode}
                                        color="pasture.600"
                                        _hover={{ bg: "pasture.100" }}
                                    >
                                        <LuRefreshCw />
                                    </IconButton>
                                </HStack>
                            </Skeleton>

                            <Skeleton loading={isInitializing}>
                                <Field.Root invalid={!!uploadError}>
                                    <Field.Label>Logo</Field.Label>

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
                                                ? "red.300"
                                                : displayUrl
                                                  ? "pasture.300"
                                                  : "border"
                                        }
                                        borderRadius="xl"
                                        p={4}
                                        cursor="pointer"
                                        onClick={() => fileInputRef.current?.click()}
                                        _hover={{
                                            borderColor: "pasture.400",
                                            bg: "pasture.50/30",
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
                                            bg="gray.50"
                                            display="flex"
                                            alignItems="center"
                                            justifyContent="center"
                                            overflow="hidden"
                                        >
                                            {displayUrl ? (
                                                <Image
                                                    src={displayUrl}
                                                    alt="Logo preview"
                                                    w="full"
                                                    h="full"
                                                    objectFit="contain"
                                                />
                                            ) : (
                                                <Icon color="gray.300" boxSize={5}>
                                                    <LuImageOff />
                                                </Icon>
                                            )}
                                        </Box>

                                        <Box flex="1">
                                            <Text fontSize="sm" fontWeight="500" color="text">
                                                {logoFile
                                                    ? "Novo logo selecionado"
                                                    : displayUrl
                                                      ? "Clique para trocar o logo"
                                                      : "Clique para fazer upload"}
                                            </Text>

                                            <Text fontSize="xs" color="muted">
                                                PNG, SVG, WebP ou JPG — máx. 5MB
                                            </Text>
                                        </Box>

                                        {logoFile && (
                                            <Icon
                                                boxSize={4}
                                                color="muted"
                                                flexShrink={0}
                                                onClick={handleRemoveLogo}
                                                _hover={{ color: "red.500" }}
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
                        </Stack>
                    </Dialog.Body>

                    <Dialog.Footer gap={3}>
                        <Button
                            variant="ghost"
                            color="gray.600"
                            _hover={{ bg: "gray.100", color: "gray.800" }}
                            onClick={onClose}
                            disabled={isLoading}
                        >
                            Cancelar
                        </Button>

                        <Button
                            bg="pasture.500"
                            color="white"
                            _hover={{ bg: "primaryHover" }}
                            onClick={handleSubmit}
                            loading={isLoading}
                            disabled={isInitializing || !isValid}
                        >
                            {isEdit ? "Salvar" : "Adicionar"}
                        </Button>
                    </Dialog.Footer>

                    <Dialog.CloseTrigger />
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root>
    );
}
