import {
    Dialog,
    Button,
    Input,
    Stack,
    Field,
    Box,
    Image,
    Text,
    Spinner,
    Icon,
    HStack,
    IconButton,
    Skeleton,
} from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { LuX, LuImageOff, LuRefreshCw } from "react-icons/lu";
import type {
    PartnerBrand,
    CreatePartnerBrandRequest,
} from "@/features/partners/types";

const CLOUDINARY_CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const CLOUDINARY_UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

const ALLOWED_LOGO_TYPES = [
    "image/png",
    "image/svg+xml",
    "image/webp",
    "image/jpeg",
];
const MAX_LOGO_SIZE_BYTES = 5 * 1024 * 1024;

const EMPTY_FORM: CreatePartnerBrandRequest = {
    name: "",
    logo_url: "",
    code: "",
};

interface Props {
    open: boolean;
    onClose: () => void;
    onSubmit: (data: CreatePartnerBrandRequest) => Promise<void>;
    onSuggestCode: () => Promise<string>;
    brand?: PartnerBrand | null;
}

async function uploadToCloudinary(file: File): Promise<string> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

    const res = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
        { method: "POST", body: formData }
    );

    if (!res.ok) throw new Error("Upload failed");

    const data = await res.json();
    return data.secure_url as string;
}

export function PartnerBrandFormDialog({
    open,
    onClose,
    onSubmit,
    onSuggestCode,
    brand,
}: Props) {
    const isEdit = !!brand;
    const fileInputRef = useRef<HTMLInputElement>(null);
    const isMountedRef = useRef(false);

    const [form, setForm] = useState<CreatePartnerBrandRequest>(EMPTY_FORM);
    const [isInitializing, setIsInitializing] = useState(true);
    const [isSuggestingCode, setIsSuggestingCode] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [codeError, setCodeError] = useState<string | null>(null);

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

        if (brand) {
            setForm({
                name: brand.name,
                logo_url: brand.logo_url,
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

    const handleFileChange = useCallback(
        async (e: React.ChangeEvent<HTMLInputElement>) => {
            const file = e.target.files?.[0];
            if (!file) return;

            if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
                setUploadError("Formato inválido. Use PNG, SVG, WebP ou JPG.");
                return;
            }

            if (file.size > MAX_LOGO_SIZE_BYTES) {
                setUploadError("Arquivo muito grande. Máximo 5MB.");
                return;
            }

            setUploadError(null);
            setIsUploading(true);

            try {
                const url = await uploadToCloudinary(file);
                if (!isMountedRef.current) return;

                setForm((prev) => ({ ...prev, logo_url: url }));
            } catch {
                if (isMountedRef.current) {
                    setUploadError("Falha no upload. Tente novamente.");
                }
            } finally {
                if (isMountedRef.current) setIsUploading(false);
                if (fileInputRef.current) fileInputRef.current.value = "";
            }
        },
        []
    );

    const handleRemoveLogo = useCallback(
        (e: React.MouseEvent) => {
            e.stopPropagation();
            setForm((prev) => ({ ...prev, logo_url: "" }));
        },
        []
    );

    const isValid =
        form.name.trim() !== "" &&
        form.logo_url.trim() !== "" &&
        form.code.length === 4;

    const handleSubmit = useCallback(async () => {
        if (!isValid) return;

        setIsLoading(true);

        try {
            await onSubmit(form);
            onClose();
        } finally {
            if (isMountedRef.current) setIsLoading(false);
        }
    }, [form, isValid, onSubmit, onClose]);

    return (
        <Dialog.Root
            open={open}
            onOpenChange={({ open }) => !open && onClose()}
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
                        {isInitializing ? (
                            <Stack gap={4}>
                                <Stack gap={2}>
                                    <Skeleton h="14px" w="40px" />
                                    <Skeleton h="40px" borderRadius="md" />
                                </Stack>
                                <Stack gap={2}>
                                    <Skeleton h="14px" w="140px" />
                                    <Skeleton h="40px" borderRadius="md" />
                                </Stack>
                                <Stack gap={2}>
                                    <Skeleton h="14px" w="40px" />
                                    <Skeleton h="88px" borderRadius="xl" />
                                </Stack>
                            </Stack>
                        ) : (
                            <Stack gap={4}>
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
                                                : form.logo_url
                                                  ? "pasture.300"
                                                  : "border"
                                        }
                                        borderRadius="xl"
                                        p={4}
                                        cursor={isUploading ? "not-allowed" : "pointer"}
                                        onClick={() =>
                                            !isUploading && fileInputRef.current?.click()
                                        }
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
                                            {isUploading ? (
                                                <Spinner size="sm" color="pasture.500" />
                                            ) : form.logo_url ? (
                                                <Image
                                                    src={form.logo_url}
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
                                                {isUploading
                                                    ? "Enviando..."
                                                    : form.logo_url
                                                      ? "Clique para trocar o logo"
                                                      : "Clique para fazer upload"}
                                            </Text>

                                            <Text fontSize="xs" color="muted">
                                                PNG, SVG, WebP ou JPG — máx. 5MB
                                            </Text>
                                        </Box>

                                        {form.logo_url && !isUploading && (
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
                            </Stack>
                        )}
                    </Dialog.Body>

                    <Dialog.Footer gap={3}>
                        <Button
                            variant="ghost"
                            color="gray.600"
                            _hover={{ bg: "gray.100", color: "gray.800" }}
                            onClick={onClose}
                            disabled={isLoading || isUploading}
                        >
                            Cancelar
                        </Button>

                        <Button
                            bg="pasture.500"
                            color="white"
                            _hover={{ bg: "primaryHover" }}
                            onClick={handleSubmit}
                            loading={isLoading}
                            disabled={isUploading || isInitializing || !isValid}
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
