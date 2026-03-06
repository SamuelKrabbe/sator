import { useState } from "react";
import {
    Box,
    Flex,
    Text,
    Button,
    Input,
    IconButton,
    Image,
    SimpleGrid,
    HStack,
    Separator,
} from "@chakra-ui/react";
import type { PartnerResponse } from "@/types";
import { LuSearch, LuTrash2, LuPencil, LuChevronLeft, LuChevronRight, LuExternalLink, LuPower, LuPowerOff } from "react-icons/lu";
import { MdAdd, MdOutlineListAlt } from "react-icons/md";
import { usePartners } from "@/hooks/partners";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { PartnerDialog } from "@/components/PartnerDialog";
import { toaster } from "@/components/ui/toaster";

const PAGE_SIZE = 12;

export default function PartnersGrid() {
    const { partners, isLoading, error, create, update, remove, refetch } = usePartners();
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingPartner, setEditingPartner] = useState<PartnerResponse | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const filtered: PartnerResponse[] = partners.filter((p: PartnerResponse) =>
        p.name?.toLowerCase().includes(search.toLowerCase()) ||
        p.slug?.toLowerCase().includes(search.toLowerCase())
    );

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const handleSubmit = async (data: {
        name: string;
        slug: string;
        logo_url: string;
        website_url: string;
        description: string;
    }) => {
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
                await create(payload);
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

    if (isLoading) return <LoadingSpinner />;
    if (error) return <Text>Erro ao carregar parceiros.</Text>;

    return (
        <>
            <Box flex="1" minH="100vh" bg="bg">
                <Box px={8} py={8}>
                    {/* Search + Add */}
                    <Flex justify="space-between" align="center" mb={6}>
                        <Box position="relative" w="300px">
                            <Box
                                position="absolute" left={3} top="50%"
                                transform="translateY(-50%)" color="muted" zIndex={1} pointerEvents="none"
                            >
                                <LuSearch size={14} />
                            </Box>
                            <Input
                                pl={9}
                                placeholder="Buscar parceiro..."
                                value={search}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                    setSearch(e.target.value);
                                    setPage(1);
                                }}
                                bg="surface" border="1px solid" borderColor="border"
                                borderRadius="lg" fontSize="sm" color="text"
                                _placeholder={{ color: "muted" }}
                                _focus={{ borderColor: "pasture.500", boxShadow: "0 0 0 1px {colors.pasture.600}" }}
                            />
                        </Box>
                        <Button
                            bg="pasture.500" color="white"
                            size="md" px={5} fontWeight="600"
                            _hover={{ bg: "pasture.600" }}
                            onClick={handleAdd}
                        >
                            <MdAdd />
                            Adicionar parceiro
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
                                    shadow="sm"
                                    overflow="hidden"
                                    display="flex"
                                    flexDirection="column"
                                    transition="box-shadow 0.15s, border-color 0.15s"
                                    _hover={{ shadow: "md", borderColor: "pasture.200" }}
                                >
                                    {/* Logo area */}
                                    <Flex
                                        align="center"
                                        justify="center"
                                        bg="gray.50"
                                        h="100px"
                                        p={4}
                                        borderBottom="1px solid"
                                        borderColor="border"
                                    >
                                        <Image
                                            src={partner.logo_url}
                                            alt={partner.name}
                                            maxH="72px"
                                            maxW="140px"
                                            objectFit="contain"
                                            onError={(e) => {
                                                e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(partner.name)}&size=72&background=random`;
                                            }}
                                        />
                                    </Flex>

                                    {/* Info */}
                                    <Box p={4} flex="1" display="flex" flexDirection="column" gap={1}>
                                        <Flex justify="space-between" align="flex-start">
                                            <Text fontSize="sm" fontWeight="600" color="text" lineClamp={1}>
                                                {partner.name}
                                            </Text>
                                            <HStack gap={1} flexShrink={0} ml={2}>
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
                                            <Text fontSize="xs" color="muted" lineClamp={2}>
                                                {partner.description}
                                            </Text>
                                        )}

                                        {partner.website_url && (
                                            <a
                                                href={partner.website_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                style={{ marginTop: "auto", paddingTop: "4px" }}
                                            >
                                                <Text
                                                    fontSize="xs"
                                                    color="pasture.600"
                                                    display="inline-flex"
                                                    alignItems="center"
                                                    gap={1}
                                                    _hover={{ color: "pasture.700", textDecoration: "underline" }}
                                                >
                                                    <LuExternalLink size={10} />
                                                    {new URL(partner.website_url).hostname.replace(/^www\./, "")}
                                                </Text>
                                            </a>
                                        )}
                                    </Box>

                                    {/* Actions */}
                                    < Separator borderColor="border" />
                                    <HStack px={3} py={2} gap={1}>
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
                                </Box>
                            ))}
                        </SimpleGrid>
                    )}

                    {/* Pagination */}
                    <Flex justify="space-between" align="center" mt={6}>
                        <Text fontSize="sm" color="muted">
                            Mostrando {filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} de {filtered.length} registros
                        </Text>
                        <HStack gap={1}>
                            <IconButton
                                size="sm" variant="ghost" color="muted" borderRadius="full"
                                aria-label="Anterior" disabled={page === 1}
                                onClick={() => setPage((p) => p - 1)}
                                _hover={{ bg: "pasture.50", color: "pasture.700" }}
                            >
                                <LuChevronLeft />
                            </IconButton>
                            <Text fontSize="sm" color="text" px={2}>
                                {page} / {totalPages}
                            </Text>
                            <IconButton
                                size="sm" variant="ghost" color="muted" borderRadius="full"
                                aria-label="Próxima" disabled={page === totalPages}
                                onClick={() => setPage((p) => p + 1)}
                                _hover={{ bg: "pasture.50", color: "pasture.700" }}
                            >
                                <LuChevronRight />
                            </IconButton>
                        </HStack>
                    </Flex>
                </Box>
            </Box >

            <PartnerDialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                onSubmit={handleSubmit}
                partner={editingPartner}
            />
        </>
    );
}
