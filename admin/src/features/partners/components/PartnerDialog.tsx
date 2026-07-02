import {
    Dialog,
    Button,
    Input,
    Stack,
    Field,
    Textarea,
    Box,
    Image,
    Text,
    Spinner,
    Icon,
} from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { LuX, LuImageOff } from "react-icons/lu";
import type { PartnerResponse } from "@/features/partners/types";

const CLOUDINARY_CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const CLOUDINARY_UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

const ALLOWED_LOGO_TYPES = ["image/png", "image/svg+xml", "image/webp", "image/jpeg"];
const MAX_LOGO_SIZE_BYTES = 5 * 1024 * 1024;

const EMPTY_FORM: PartnerFormData = {
    name: "",
    slug: "",
    logo_url: "",
    website_url: "",
    description: "",
};

interface PartnerFormData {
    name: string;
    slug: string;
    logo_url: string;
    website_url: string;
    description: string;
}

interface Props {
    open: boolean;
    onClose: () => void;
    onSubmit: (data: PartnerFormData) => Promise<void>;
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

export function PartnerDialog({ open, onClose, onSubmit, partner }: Props) {
    const isEdit = !!partner;
    const fileInputRef = useRef<HTMLInputElement>(null);
    const isMountedRef = useRef(false);

    const [form, setForm] = useState<PartnerFormData>(EMPTY_FORM);
    const [isLoading, setIsLoading] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        if (!open) return;

        setUploadError(null);

        if (partner) {
            setForm({
                name: partner.name,
                slug: partner.slug,
                logo_url: partner.logo_url,
                website_url: partner.website_url ?? "",
                description: partner.description ?? "",
            });
        } else {
            setForm(EMPTY_FORM);
        }
    }, [partner, open]);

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

    const handleRemoveLogo = useCallback((e: React.MouseEvent) => {
        e.stopPropagation();
        setForm((prev) => ({ ...prev, logo_url: "" }));
    }, []);

    const handleSubmit = useCallback(async () => {
        setIsLoading(true);
        try {
            await onSubmit(form);
            onClose();
        } finally {
            if (isMountedRef.current) setIsLoading(false);
        }
    }, [form, onSubmit, onClose]);

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                <Dialog.Backdrop />
                <Dialog.Content borderRadius="2xl" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto">
                    <Dialog.Header>
                        <Dialog.Title>{isEdit ? "Editar parceiro" : "Adicionar parceiro"}</Dialog.Title>
                    </Dialog.Header>
                    <Dialog.Body>
                        <Stack gap={4}>
                            <Field.Root>
                                <Field.Label>Nome</Field.Label>
                                <Input
                                    value={form.name}
                                    onChange={handleNameChange}
                                    placeholder="Nome do parceiro"
                                />
                            </Field.Root>

                            {/* Logo upload */}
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
                                    borderColor={uploadError ? "red.300" : form.logo_url ? "pasture.300" : "border"}
                                    borderRadius="xl"
                                    p={4}
                                    cursor={isUploading ? "not-allowed" : "pointer"}
                                    onClick={() => !isUploading && fileInputRef.current?.click()}
                                    _hover={{ borderColor: "pasture.400", bg: "pasture.50/30" }}
                                    transition="all 0.15s"
                                    display="flex"
                                    alignItems="center"
                                    gap={4}
                                >
                                    {/* Preview */}
                                    <Box
                                        w="56px" h="56px" flexShrink={0}
                                        borderRadius="lg" border="1px solid" borderColor="border"
                                        bg="gray.50" display="flex" alignItems="center" justifyContent="center"
                                        overflow="hidden"
                                    >
                                        {isUploading ? (
                                            <Spinner size="sm" color="pasture.500" />
                                        ) : form.logo_url ? (
                                            <Image
                                                src={form.logo_url}
                                                alt="Logo preview"
                                                w="full" h="full" objectFit="contain"
                                            />
                                        ) : (
                                            <Icon color="gray.300" boxSize={5}>
                                                <LuImageOff />
                                            </Icon>
                                        )}
                                    </Box>

                                    {/* Label */}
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

                                    {/* Clear */}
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
                                    <Field.ErrorText fontSize="xs">{uploadError}</Field.ErrorText>
                                )}
                            </Field.Root>

                            <Field.Root>
                                <Field.Label>Website (opcional)</Field.Label>
                                <Input
                                    value={form.website_url}
                                    onChange={set("website_url")}
                                    placeholder="https://parceiro.com.br"
                                />
                            </Field.Root>

                            <Field.Root>
                                <Field.Label>Descrição (opcional)</Field.Label>
                                <Textarea
                                    value={form.description}
                                    onChange={set("description")}
                                    placeholder="Breve descrição do parceiro..."
                                    rows={3}
                                />
                            </Field.Root>
                        </Stack>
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
                            disabled={isUploading || !form.logo_url || !form.name}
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
