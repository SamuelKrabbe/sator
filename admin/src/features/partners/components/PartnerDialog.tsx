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
    Icon,
} from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { LuX, LuImageOff } from "react-icons/lu";
import { type PartnerResponse } from "@/features/partners";
import { useImageURL } from "@/features/images";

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
    const isEdit = !!partner;
    const fileInputRef = useRef<HTMLInputElement>(null);
    const isMountedRef = useRef(false);

    const [form, setForm] = useState<PartnerFormData>(EMPTY_FORM);
    const [logoFile, setLogoFile] = useState<File | null>(null);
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

    const handleSubmit = useCallback(async () => {
        setIsLoading(true);
        try {
            await onSubmit({ ...form, logo: logoFile ?? undefined });
            onClose();
        } finally {
            if (isMountedRef.current) setIsLoading(false);
        }
    }, [form, logoFile, onSubmit, onClose]);

    const displayUrl = previewUrl ?? existingLogoUrl;

    // toSlug() strips anything that isn't a-z/0-9/space/hyphen, so a name made
    // only of symbols or emoji derives to an empty slug even though the name
    // field itself is non-empty — catch that before it reaches the server.
    const slugError =
        !isEdit && form.name.trim() !== "" && form.slug.trim() === ""
            ? "Esse nome não gera um identificador válido. Adicione letras ou números."
            : null;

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
                            <Field.Root invalid={!!slugError}>
                                <Field.Label>Nome</Field.Label>
                                <Input
                                    value={form.name}
                                    onChange={handleNameChange}
                                    placeholder="Nome do parceiro"
                                />
                                {slugError && (
                                    <Field.ErrorText fontSize="xs">{slugError}</Field.ErrorText>
                                )}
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
                                    borderColor={uploadError ? "red.300" : displayUrl ? "pasture.300" : "border"}
                                    borderRadius="xl"
                                    p={4}
                                    cursor="pointer"
                                    onClick={() => fileInputRef.current?.click()}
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
                                        {displayUrl ? (
                                            <Image
                                                src={displayUrl}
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

                                    {/* Clear (only the newly-selected, unsaved file) */}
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
                            disabled={!form.name || !!slugError || (!isEdit && !logoFile)}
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
