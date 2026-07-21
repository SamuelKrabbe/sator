import { useState } from "react";
import {
    Box,
    Flex,
    Text,
    Button,
    IconButton,
    Image,
    SimpleGrid,
    HStack,
    Separator,
    Heading,
} from "@chakra-ui/react";
import { LuTrash2, LuPencil, LuExternalLink, LuPower, LuPowerOff, LuTags } from "react-icons/lu";
import { MdAdd, MdOutlineListAlt } from "react-icons/md";
import { ErrorState, LoadingSpinner, SearchBar, TablePagination } from "@/components/common";
import { toaster } from "@/components/ui";
import {
  type PartnerResponse,
  type PartnerSubmitData,
  usePartners,
  PartnerDialog,
  PartnerBrandsDialog
} from "@/features/partners";
import { useImageURLs } from "@/features/images";

const PAGE_SIZE = 12;

function PartnerLogo({ name, url }: { name: string; url: string | undefined }) {
    const fallback = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&size=72&background=random`;

    return (
        <Image
            src={url ?? fallback}
            alt={name}
            maxH={{ base: "48px", sm: "72px" }}
            maxW={{ base: "70px", sm: "140px" }}
            objectFit="contain"
            onError={(e) => {
                e.currentTarget.src = fallback;
            }}
        />
    );
}

export function PartnersGrid() {
    const { partners, isLoading, error, create, update, remove, refetch } = usePartners();
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingPartner, setEditingPartner] = useState<PartnerResponse | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [brandsDialogOpen, setBrandsDialogOpen] = useState(false);
    const [brandsPartner, setBrandsPartner] = useState<PartnerResponse | null>(null);

    const filtered: PartnerResponse[] = partners.filter((p: PartnerResponse) =>
        p.name?.toLowerCase().includes(search.toLowerCase()) ||
        p.slug?.toLowerCase().includes(search.toLowerCase())
    );

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    // Resolve every visible partner's logo in one batched request rather than
    // one request per card.
    const logoUrls = useImageURLs(paginated.map((p) => p.logo_image_id));

    const handleOpenBrands = (partner: PartnerResponse) => {
        setBrandsPartner(partner);
        setBrandsDialogOpen(true);
    };

    const handleSubmit = async (data: PartnerSubmitData) => {
        const payload = {
            ...data,
            website_url: data.website_url || undefined,
            description: data.description || undefined,
        };
        try {
            if (editingPartner) {
                await update(editingPartner.id, payload);
                toaster.create({
                    title: "Parceiro atualizado",
                    description: `${data.name} foi atualizado com sucesso.`,
                    type: "success",
                    duration: 3000,
                });
            } else {
                if (!payload.logo) {
                    throw new Error("Logo é obrigatório.");
                }
                await create({ ...payload, logo: payload.logo });
                toaster.create({
                    title: "Parceiro adicionado",
                    description: `${data.name} foi adicionado com sucesso.`,
                    type: "success",
                    duration: 3000,
                });
            }
            refetch();
        } catch (err) {
            const message = err instanceof Error ? err.message : null;
            const knownErrors: Record<string, string> = {
                "slug already in use": "Este slug já está em uso. Escolha outro.",
            };
            toaster.create({
                title: editingPartner ? "Erro ao atualizar parceiro" : "Erro ao adicionar parceiro",
                description: (message && knownErrors[message]) ?? "Não foi possível salvar o parceiro. Tente novamente.",
                type: "error",
                duration: 4000,
            });
        }
    };

    const handleAdd = () => { setEditingPartner(null); setDialogOpen(true); };
    const handleEdit = (partner: PartnerResponse) => { setEditingPartner(partner); setDialogOpen(true); };

    const handleToggleActive = async (partner: PartnerResponse) => {
        try {
            await update(partner.id, { is_active: !partner.is_active });
            refetch();
            toaster.create({
                title: partner.is_active ? "Parceiro desativado" : "Parceiro ativado",
                description: `${partner.name} foi ${partner.is_active ? "desativado" : "ativado"} com sucesso.`,
                type: "success",
                duration: 3000,
            });
        } catch {
            toaster.create({
                title: "Erro ao atualizar parceiro",
                description: "Não foi possível atualizar o status. Tente novamente.",
                type: "error",
                duration: 4000,
            });
        }
    };

    const handleDeleteClick = async (id: string) => {
        if (deletingId === id) {
            const partner = partners.find((p) => p.id === id);
            try {
                await remove(id);
                setDeletingId(null);
                toaster.create({
                    title: "Parceiro removido",
                    description: `${partner?.name ?? "Parceiro"} foi removido com sucesso.`,
                    type: "success",
                    duration: 3000,
                });
            } catch {
                setDeletingId(null);
                toaster.create({
                    title: "Erro ao remover parceiro",
                    description: "Não foi possível remover o parceiro. Tente novamente.",
                    type: "error",
                    duration: 4000,
                });
            }
        } else {
            setDeletingId(id);
        }
    };

    return (
        <>
            <Box flex="1" minH="100vh" bg="bg">
                <Box px={{ base: 4, md: 8 }} py={{ base: 5, md: 8 }}>
                    {isLoading ? (
                        <LoadingSpinner />
                    ) : error ? (
                        <ErrorState message="Não foi possível carregar os parceiros." onRetry={refetch} />
                    ) : (
                        <>
                            {/* Header */}
                            <Flex
                              direction={{ base: "column", md: "row" }}
                              justify="space-between"
                              align={{ base: "flex-start", md: "center" }}
                              gap={3}
                              mb={{ base: 5, md: 8 }}
                            >
                              <Heading fontSize={{ base: "xl", md: "2xl" }} fontWeight="700" color="text">
                                Parceiros
                              </Heading>
                            </Flex>

                            {/* Search + Add */}
                            <Flex align="center" gap={2} mb={6}>
                                <Box flex="1" minW={0}>
                                    <SearchBar
                                        value={search}
                                        placeholder="Buscar parceiro..."
                                        onChange={(val) => { setSearch(val); setPage(1); }}
                                    />
                                </Box>
                                <Button
                                    bg="pasture.500"
                                    color="white"
                                    size="md"
                                    fontWeight="600"
                                    flexShrink={0}
                                    _hover={{ bg: "pasture.600" }}
                                    onClick={handleAdd}
                                >
                                    <MdAdd />
                                    <Box as="span" display={{ base: "none", sm: "inline" }}>
                                        Adicionar parceiro
                                    </Box>
                                </Button>
                            </Flex>

                            {/* Cards */}
                            {paginated.length === 0 ? (
                                <Flex direction="column" align="center" justify="center" py={20} gap={3}>
                                    <Box color="pasture.300" fontSize="40px"><MdOutlineListAlt /></Box>
                                    <Text color="muted" fontSize="sm">Nenhum parceiro encontrado.</Text>
                                </Flex>
                            ) : (
                                <SimpleGrid columns={{ base: 1, sm: 2, md: 3, lg: 4 }} gap={4}>
                                    {paginated.map((partner) => (
                                        <Box
                                            key={partner.id}
                                            bg="surface"
                                            border="1px solid"
                                            borderColor="border"
                                            borderRadius="2xl"
                                            overflow="hidden"
                                            display="flex"
                                            flexDirection={{ base: "row", sm: "column" }}
                                            transition="box-shadow 0.15s, border-color 0.15s"
                                            _hover={{ shadow: "md", borderColor: "pasture.200" }}
                                        >
                                            {/* Logo area */}
                                            <Flex
                                                align="center"
                                                justify="center"
                                                bg="gray.50"
                                                w={{ base: "90px", sm: "auto" }}
                                                h={{ base: "auto", sm: "100px" }}
                                                p={3}
                                                borderBottom={{ base: "none", sm: "1px solid" }}
                                                borderRight={{ base: "1px solid", sm: "none" }}
                                                borderColor="border"
                                                flexShrink={0}
                                            >
                                                <PartnerLogo name={partner.name} url={logoUrls[partner.logo_image_id]} />
                                            </Flex>

                                            {/* Wrapper for Info + Actions */}
                                            <Flex direction="column" flex="1" minW={0}>
                                                {/* Info */}
                                                <Box p={{ base: 3, sm: 4 }} flex="1" display="flex" flexDirection="column" gap={1}>
                                                    <Flex justify="space-between" align="flex-start" gap={2}>
                                                        <Text fontSize="sm" fontWeight="600" color="text" lineClamp={3}>
                                                            {partner.name}
                                                        </Text>
                                                        <HStack gap={1} flexShrink={0}>
                                                            <Box
                                                                w="6px" h="6px" borderRadius="full"
                                                                bg={partner.is_active ? "pasture.500" : "warning.600"}
                                                                flexShrink={0}
                                                            />
                                                            <Text fontSize="xs" fontWeight="600" color={partner.is_active ? "pasture.500" : "warning.600"}>
                                                                {partner.is_active ? "Ativo" : "Inativo"}
                                                            </Text>
                                                        </HStack>
                                                    </Flex>

                                                    {partner.description && (
                                                        <Text fontSize="xs" color="muted" lineClamp={{ base: 1, sm: 2 }}>
                                                            {partner.description}
                                                        </Text>
                                                    )}

                                                    {partner.website_url && (
                                                        <a
                                                            href={partner.website_url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            style={{ marginTop: "auto", paddingTop: "4px", display: "flex", minWidth: 0 }}
                                                        >
                                                            <Text
                                                                fontSize="xs"
                                                                color="pasture.600"
                                                                display="inline-flex"
                                                                alignItems="center"
                                                                gap={1}
                                                                _hover={{ color: "pasture.700", textDecoration: "underline" }}
                                                                maxW="full"
                                                            >
                                                                <Box as="span" display="flex" flexShrink={0}>
                                                                    <LuExternalLink size={10} />
                                                                </Box>

                                                                <Box as="span" overflow="hidden" textOverflow="ellipsis" whiteSpace="nowrap">
                                                                    {new URL(partner.website_url).hostname.replace(/^www\./, "")}
                                                                </Box>
                                                            </Text>
                                                        </a>
                                                    )}

                                                {/* Brands Count Meta Badge */}
                                                <HStack gap={1} color="muted" fontSize="xs" mt={1}>
                                                    <LuTags size={12} />
                                                    <Text fontWeight="500">
                                                        {partner.metadata?.brandsCount ?? 0} {partner.metadata?.brandsCount === 1 ? "marca" : "marcas"}
                                                    </Text>
                                                </HStack>
                                                </Box>

                                                {/* Actions */}
                                                <Separator borderColor="border" />
                                                <HStack px={{ base: 2, sm: 3 }} py={{ base: 1.5, sm: 2 }} gap={1}>
                                                    <IconButton
                                                        size="xs" variant="ghost" color="muted"
                                                        borderRadius="md" aria-label="Marcas"
                                                        flex="1"
                                                        _hover={{ color: "pasture.700", bg: "pasture.50" }}
                                                        onClick={() => handleOpenBrands(partner)}
                                                    >
                                                        <LuTags />
                                                    </IconButton>

                                                    <IconButton
                                                        size="xs" variant="ghost" color="muted"
                                                        borderRadius="md" aria-label="Editar"
                                                        flex="1"
                                                        _hover={{ color: "pasture.700", bg: "pasture.50" }}
                                                        onClick={() => handleEdit(partner)}
                                                    >
                                                        <LuPencil />
                                                    </IconButton>

                                                    <IconButton
                                                        size="xs" variant="ghost" borderRadius="md"
                                                        flex="1" aria-label={partner.is_active ? "Desativar" : "Ativar"}
                                                        color={partner.is_active ? "muted" : "pasture.500"}
                                                        _hover={{
                                                            color: partner.is_active ? "warning.600" : "pasture.600",
                                                            bg: partner.is_active ? "warning.50" : "pasture.50",
                                                        }}
                                                        onClick={() => handleToggleActive(partner)}
                                                    >
                                                        {partner.is_active ? <LuPowerOff /> : <LuPower />}
                                                    </IconButton>

                                                    <Button
                                                        size="xs"
                                                        variant="ghost"
                                                        borderRadius="md"
                                                        flex="1"
                                                        fontWeight="500"
                                                        color={deletingId === partner.id ? "white" : "muted"}
                                                        bg={deletingId === partner.id ? "red.500" : "transparent"}
                                                        _hover={{
                                                            color: deletingId === partner.id ? "white" : "red.500",
                                                            bg: deletingId === partner.id ? "red.600" : "red.50",
                                                        }}
                                                        onClick={() => handleDeleteClick(partner.id)}
                                                        onBlur={() => setDeletingId(null)}
                                                    >
                                                        {deletingId === partner.id ? "Confirmar" : <LuTrash2 />}
                                                    </Button>
                                                </HStack>
                                            </Flex>
                                        </Box>
                                    ))}
                                </SimpleGrid>
                            )}

                            <TablePagination
                                page={page}
                                totalPages={totalPages}
                                totalRecords={filtered.length}
                                pageSize={PAGE_SIZE}
                                onPageChange={setPage}
                            />
                        </>
                    )}
                </Box>
            </Box>

            <PartnerDialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                onSubmit={handleSubmit}
                partner={editingPartner}
            />
            <PartnerBrandsDialog
                open={brandsDialogOpen}
                partner={brandsPartner}
                onClose={() => setBrandsDialogOpen(false)}
                onChange={refetch}
            />
        </>
    );
}
