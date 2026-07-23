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
import { useLanguage } from "@/i18n";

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
    const { t } = useLanguage();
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
                    title: t('partners.updatedToast'),
                    description: t('partners.updatedDescription', { name: data.name }),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            } else {
                if (!payload.logo) {
                    throw new Error(t('partners.logoRequiredError'));
                }
                await create({ ...payload, logo: payload.logo });
                toaster.create({
                    title: t('partners.addedToast'),
                    description: t('partners.addedDescription', { name: data.name }),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            }
            refetch();
        } catch (err) {
            const message = err instanceof Error ? err.message : null;
            const knownErrors: Record<string, string> = {
                "slug already in use": t('partners.slugInUseError'),
            };
            toaster.create({
                title: editingPartner ? t('partners.updateErrorToast') : t('partners.addErrorToast'),
                description: (message && knownErrors[message]) ?? t('partners.saveErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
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
                title: partner.is_active ? t('partners.deactivatedToast') : t('partners.activatedToast'),
                description: partner.is_active
                    ? t('partners.deactivatedDescription', { name: partner.name })
                    : t('partners.activatedDescription', { name: partner.name }),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch {
            toaster.create({
                title: t('partners.statusUpdateErrorToast'),
                description: t('partners.statusUpdateErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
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
                    title: t('partners.removedToast'),
                    description: t('partners.removedDescription', { name: partner?.name ?? "" }),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            } catch {
                setDeletingId(null);
                toaster.create({
                    title: t('partners.removeErrorToast'),
                    description: t('partners.removeErrorDescription'),
                    type: "error",
                    duration: 4000,
                    closable: true,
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
                        <ErrorState message={t('partners.loadError')} onRetry={refetch} />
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
                                {t('partners.pageTitle')}
                              </Heading>
                            </Flex>

                            {/* Search + Add */}
                            <Flex align="center" gap={2} mb={6}>
                                <Box flex="1" minW={0}>
                                    <SearchBar
                                        value={search}
                                        placeholder={t('partners.searchPlaceholder')}
                                        onChange={(val) => { setSearch(val); setPage(1); }}
                                    />
                                </Box>
                                <Button
                                    bg={{ _light: "pasture.500", _dark: "pasture.400" }}
                                    color={{ _light: "white", _dark: "gray.900" }}
                                    size="md"
                                    fontWeight="600"
                                    flexShrink={0}
                                    _hover={{ bg: { _light: "pasture.600", _dark: "pasture.300" } }}
                                    onClick={handleAdd}
                                >
                                    <MdAdd />
                                    <Box as="span" display={{ base: "none", sm: "inline" }}>
                                        {t('partners.addButton')}
                                    </Box>
                                </Button>
                            </Flex>

                            {/* Cards */}
                            {paginated.length === 0 ? (
                                <Flex direction="column" align="center" justify="center" py={20} gap={3}>
                                    <Box color={{ _light: "pasture.300", _dark: "pasture.700" }} fontSize="40px"><MdOutlineListAlt /></Box>
                                    <Text color="muted" fontSize="sm">{t('partners.emptyState')}</Text>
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
                                            _hover={{ shadow: "md", borderColor: { _light: "pasture.200", _dark: "pasture.700" } }}
                                        >
                                            {/* Logo area */}
                                            <Flex
                                                align="center"
                                                justify="center"
                                                bg="border"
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
                                                                bg={partner.is_active ? { _light: "pasture.500", _dark: "pasture.400" } : "warning.600"}
                                                                flexShrink={0}
                                                            />
                                                            <Text fontSize="xs" fontWeight="600" color={partner.is_active ? { _light: "pasture.500", _dark: "pasture.400" } : "warning.600"}>
                                                                {partner.is_active ? t('partners.activeStatus') : t('partners.inactiveStatus')}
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
                                                                color={{ _light: "pasture.600", _dark: "pasture.400" }}
                                                                display="inline-flex"
                                                                alignItems="center"
                                                                gap={1}
                                                                _hover={{ color: { _light: "pasture.700", _dark: "pasture.300" }, textDecoration: "underline" }}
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
                                                        {partner.metadata?.brandsCount ?? 0} {partner.metadata?.brandsCount === 1 ? t('partners.brandSingular') : t('partners.brandPlural')}
                                                    </Text>
                                                </HStack>
                                                </Box>

                                                {/* Actions */}
                                                <Separator borderColor="border" />
                                                <HStack px={{ base: 2, sm: 3 }} py={{ base: 1.5, sm: 2 }} gap={1}>
                                                    <IconButton
                                                        size="xs" variant="ghost" color="muted"
                                                        borderRadius="md" aria-label={t('partners.brandsAria')}
                                                        flex="1"
                                                        _hover={{ color: { _light: "pasture.700", _dark: "pasture.300" }, bg: { _light: "pasture.50", _dark: "pasture.900" } }}
                                                        onClick={() => handleOpenBrands(partner)}
                                                    >
                                                        <LuTags />
                                                    </IconButton>

                                                    <IconButton
                                                        size="xs" variant="ghost" color="muted"
                                                        borderRadius="md" aria-label={t('partners.editAria')}
                                                        flex="1"
                                                        _hover={{ color: { _light: "pasture.700", _dark: "pasture.300" }, bg: { _light: "pasture.50", _dark: "pasture.900" } }}
                                                        onClick={() => handleEdit(partner)}
                                                    >
                                                        <LuPencil />
                                                    </IconButton>

                                                    <IconButton
                                                        size="xs" variant="ghost" borderRadius="md"
                                                        flex="1" aria-label={partner.is_active ? t('partners.deactivateAria') : t('partners.activateAria')}
                                                        color={partner.is_active ? "muted" : { _light: "pasture.500", _dark: "pasture.400" }}
                                                        _hover={{
                                                            color: partner.is_active ? { _light: "warning.600", _dark: "warning.400" } : { _light: "pasture.600", _dark: "pasture.300" },
                                                            bg: partner.is_active ? { _light: "warning.50", _dark: "warning.900" } : { _light: "pasture.50", _dark: "pasture.900" },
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
                                                            color: deletingId === partner.id ? "white" : { _light: "red.500", _dark: "red.400" },
                                                            bg: deletingId === partner.id ? "red.600" : { _light: "red.50", _dark: "red.900" },
                                                        }}
                                                        onClick={() => handleDeleteClick(partner.id)}
                                                        onBlur={() => setDeletingId(null)}
                                                    >
                                                        {deletingId === partner.id ? t('partners.confirmButton') : <LuTrash2 />}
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
