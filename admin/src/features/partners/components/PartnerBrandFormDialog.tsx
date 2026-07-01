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
} from "@chakra-ui/react";
import { useState, useEffect, useRef } from "react";
import { LuX, LuImageOff } from "react-icons/lu";
import type { PartnerBrand, PartnerBrandFormData } from "@/features/partners/types";

const CLOUDINARY_CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const CLOUDINARY_UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

interface Props {
    open: boolean;
    onClose: () => void;
    onSubmit: (data: PartnerBrandFormData) => Promise<void>;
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

export function PartnerBrandFormDialog({ open, onClose, onSubmit, brand }: Props) {
    const isEdit = !!brand;
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [form, setForm] = useState<PartnerBrandFormData>({ name: "", logo_url: "", code: "" });
    const [isLoading, setIsLoading] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [codeError, setCodeError] = useState<string | null>(null);

    useEffect(() => {
        if (brand) {
            setForm({ name: brand.name, logo_url: brand.logo_url, code: brand.code });
        } else {
            setForm({ name: "", logo_url: "", code: "" });
        }
        setUploadError(null);
        setCodeError(null);
    }, [brand, open]);

    const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 4);
        setForm((prev) => ({ ...prev, code: digitsOnly }));
        setCodeError(digitsOnly.length > 0 && digitsOnly.length < 4 ? "O código deve ter 4 dígitos." : null);
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const allowed = ["image/png", "image/svg+xml", "image/webp", "image/jpeg"];
        if (!allowed.includes(file.type)) {
            setUploadError("Formato inválido. Use PNG, SVG, WebP ou JPG.");
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setUploadError("Arquivo muito grande. Máximo 5MB.");
            return;
        }

        setUploadError(null);
        setIsUploading(true);
        try {
            const url = await uploadToCloudinary(file);
            setForm((prev) => ({ ...prev, logo_url: url }));
        } catch {
            setUploadError("Falha no upload. Tente novamente.");
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const isValid = form.name && form.logo_url && form.code.length === 4;

    const handleSubmit = async () => {
        if (!isValid) return;
        setIsLoading(true);
        try {
            await onSubmit(form);
            onClose();
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                <Dialog.Backdrop />
                <Dialog.Content borderRadius="2xl" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto">
                    <Dialog.Header>
                        <Dialog.Title>{isEdit ? "Editar marca" : "Adicionar marca"}</Dialog.Title>
                    </Dialog.Header>
                    <Dialog.Body>
                        <Stack gap={4}>
                            <Field.Root>
                                <Field.Label>Nome</Field.Label>
                                <Input
                                    value={form.name}
                                    onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                                    placeholder="Nome da marca"
                                />
                            </Field.Root>

                            <Field.Root invalid={!!codeError}>
                                <Field.Label>Código de login (4 dígitos)</Field.Label>
                                <Input
                                    value={form.code}
                                    onChange={handleCodeChange}
                                    placeholder="0000"
                                    inputMode="numeric"
                                    maxLength={4}
                                    letterSpacing="0.3em"
                                    fontFamily="mono"
                                />
                                {codeError && <Field.ErrorText fontSize="xs">{codeError}</Field.ErrorText>}
                            </Field.Root>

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
                                    <Box
                                        w="56px" h="56px" flexShrink={0}
                                        borderRadius="lg" border="1px solid" borderColor="border"
                                        bg="gray.50" display="flex" alignItems="center" justifyContent="center"
                                        overflow="hidden"
                                    >
                                        {isUploading ? (
                                            <Spinner size="sm" color="pasture.500" />
                                        ) : form.logo_url ? (
                                            <Image src={form.logo_url} alt="Logo preview" w="full" h="full" objectFit="contain" />
                                        ) : (
                                            <Icon color="gray.300" boxSize={5}>
                                                <LuImageOff />
                                            </Icon>
                                        )}
                                    </Box>

                                    <Box flex="1">
                                        <Text fontSize="sm" fontWeight="500" color="text">
                                            {isUploading ? "Enviando..." : form.logo_url ? "Clique para trocar o logo" : "Clique para fazer upload"}
                                        </Text>
                                        <Text fontSize="xs" color="muted">PNG, SVG, WebP ou JPG — máx. 5MB</Text>
                                    </Box>

                                    {form.logo_url && !isUploading && (
                                        <Icon
                                            boxSize={4}
                                            color="muted"
                                            flexShrink={0}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setForm((prev) => ({ ...prev, logo_url: "" }));
                                            }}
                                            _hover={{ color: "red.500" }}
                                            cursor="pointer"
                                        >
                                            <LuX />
                                        </Icon>
                                    )}
                                </Box>

                                {uploadError && <Field.ErrorText fontSize="xs">{uploadError}</Field.ErrorText>}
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
                            disabled={isUploading || !isValid}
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
