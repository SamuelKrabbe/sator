import { useState, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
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
    NativeSelect,
} from "@chakra-ui/react";
import { LuTrash2, LuPencil, LuImageOff, LuRuler, LuPlus, LuList, LuSearch, LuFilter } from "react-icons/lu";
import { ErrorState, LoadingSpinner, SearchBar, TablePagination } from "@/components/common";
import { HeaderActionOverlay, toaster } from "@/components/ui";
import { usePageHeader, PageActions } from "@/components/layout";
import {
    type PartnerBrand,
    type PartnerBrandSubmitData,
    usePartners,
    PartnerBrandFormDialog,
} from "@/features/partners";
import { useImageURLs } from "@/features/images";
import { useLanguage } from "@/i18n";

const PAGE_SIZE = 12;

function BrandLogo({ name, url }: { name: string; url: string | undefined }) {
    if (!url) {
        return (
            <Box color={{ _light: "gray.300", _dark: "gray.600" }} fontSize="24px">
                <LuImageOff />
            </Box>
        );
    }
    return <Image src={url} alt={name} maxH="48px" maxW="80px" objectFit="contain" />;
}

export function BrandsGrid() {
    usePageHeader('pageTitles.brands');
    const { t } = useLanguage();
    const {
        partners,
        allBrands,
        isBrandsLoading: isLoading,
        error,
        createBrand,
        updateBrand,
        removeBrand,
        refetchBrands: refetch,
        suggestBrandCode,
        getDefaultBrsBrandInfo,
    } = usePartners();
    const navigate = useNavigate();

    const [searchParams, setSearchParams] = useSearchParams();
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [formOpen, setFormOpen] = useState(false);
    const [editingBrand, setEditingBrand] = useState<PartnerBrand | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const partnerFilter = searchParams.get("partner") ?? "";

    const setPartnerFilter = (id: string) => {
        setPage(1);
        setSearchParams(id ? { partner: id } : {});
    };

    const partnersById = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

    const filtered: PartnerBrand[] = allBrands.filter((b) => {
        if (partnerFilter && b.partner_id !== partnerFilter) return false;
        const partnerName = partnersById.get(b.partner_id)?.name ?? "";
        const term = search.toLowerCase();
        return (
            b.name.toLowerCase().includes(term) ||
            b.code.toLowerCase().includes(term) ||
            partnerName.toLowerCase().includes(term)
        );
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    // Resolve every visible brand's logo, and every visible brand's partner's
    // logo, in two batched requests rather than one request per card.
    const logoUrls = useImageURLs(paginated.map((b) => b.logo_image_id));
    const partnerLogoUrls = useImageURLs(paginated.map((b) => partnersById.get(b.partner_id)?.logo_image_id));

    const handleAdd = () => { setEditingBrand(null); setFormOpen(true); };
    const handleEdit = (brand: PartnerBrand) => { setEditingBrand(brand); setFormOpen(true); };

    const handleFormSubmit = async (data: PartnerBrandSubmitData) => {
        try {
            if (editingBrand) {
                await updateBrand(editingBrand.id, data);
                toaster.create({
                    title: t('partnersBrandsDialog.updatedToast'),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            } else {
                if (!data.logo) {
                    throw new Error(t('partnersBrandsDialog.logoRequiredError'));
                }
                await createBrand(data.partner_id, { ...data, logo: data.logo });
                toaster.create({
                    title: t('partnersBrandsDialog.addedToast'),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            }
            refetch();
        } catch (err) {
            const message = err instanceof Error ? err.message : null;
            const knownErrors: Record<string, string> = {
                "brand code already in use": t('partnersBrandsDialog.codeInUseError'),
            };
            toaster.create({
                title: editingBrand
                    ? t('partnersBrandsDialog.updateErrorToast')
                    : t('partnersBrandsDialog.addErrorToast'),
                description: (message && knownErrors[message]) ?? t('partnersBrandsDialog.saveErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            throw err;
        }
    };

    const handleDeleteClick = async (id: string) => {
        if (deletingId === id) {
            try {
                await removeBrand(id);
                setDeletingId(null);
                toaster.create({
                    title: t('partnersBrandsDialog.removedToast'),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            } catch {
                setDeletingId(null);
                toaster.create({
                    title: t('partnersBrandsDialog.removeErrorToast'),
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
                        <ErrorState message={t('brands.loadError')} onRetry={refetch} />
                    ) : (
                        <>
                            <PageActions>
                                <HeaderActionOverlay icon={<LuSearch />} label={t('brands.searchPlaceholder')} closeLabel={t('common.close')}>
                                    <Box minW={{ md: "200px" }} w={{ base: "full", md: "auto" }}>
                                        <SearchBar
                                            value={search}
                                            placeholder={t('brands.searchPlaceholder')}
                                            onChange={(val) => { setSearch(val); setPage(1); }}
                                        />
                                    </Box>
                                </HeaderActionOverlay>

                                <HeaderActionOverlay icon={<LuFilter />} label={t('brands.partnerFilterLabel')} closeLabel={t('common.close')}>
                                    <NativeSelect.Root w={{ base: "full", md: "auto" }} minW={{ md: "180px" }}>
                                        <NativeSelect.Field
                                            value={partnerFilter}
                                            onChange={(e) => setPartnerFilter(e.target.value)}
                                            aria-label={t('brands.partnerFilterLabel')}
                                        >
                                            <option value="">{t('brands.allPartnersOption')}</option>
                                            {partners.map((p) => (
                                                <option key={p.id} value={p.id}>{p.name}</option>
                                            ))}
                                        </NativeSelect.Field>
                                        <NativeSelect.Indicator />
                                    </NativeSelect.Root>
                                </HeaderActionOverlay>

                                <Button
                                    bg={{ _light: "pasture.500", _dark: "pasture.400" }}
                                    color={{ _light: "white", _dark: "gray.900" }}
                                    size="md"
                                    fontWeight="600"
                                    flexShrink={0}
                                    _hover={{ bg: { _light: "pasture.600", _dark: "pasture.300" } }}
                                    onClick={handleAdd}
                                >
                                    <LuPlus />
                                    <Box as="span" display={{ base: "none", md: "inline" }}>
                                        {t('partnersBrandsDialog.addButton')}
                                    </Box>
                                </Button>
                            </PageActions>

                            {paginated.length === 0 ? (
                                <Flex direction="column" align="center" justify="center" py={20} gap={3}>
                                    <Box color={{ _light: "pasture.300", _dark: "pasture.700" }} fontSize="40px"><LuList /></Box>
                                    <Text color="muted" fontSize="sm">{t('brands.emptyState')}</Text>
                                </Flex>
                            ) : (
                                <SimpleGrid columns={{ base: 1, sm: 2, md: 3, lg: 4 }} gap={4}>
                                    {paginated.map((brand) => {
                                        const partner = partnersById.get(brand.partner_id);
                                        return (
                                            <Box
                                                key={brand.id}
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
                                                <Flex
                                                    align="center"
                                                    justify="center"
                                                    // Fixed light plate in both modes: brand logo artwork is
                                                    // supplied as dark ink for light backgrounds and cannot be
                                                    // recoloured, so it disappears on a dark plate.
                                                    bg="gray.200"
                                                    w={{ base: "90px", sm: "auto" }}
                                                    h={{ base: "auto", sm: "100px" }}
                                                    p={3}
                                                    borderBottom={{ base: "none", sm: "1px solid" }}
                                                    borderRight={{ base: "1px solid", sm: "none" }}
                                                    borderColor="border"
                                                    flexShrink={0}
                                                >
                                                    <BrandLogo name={brand.name} url={logoUrls[brand.logo_image_id]} />
                                                </Flex>

                                                <Flex direction="column" flex="1" minW={0}>
                                                    <Box p={{ base: 3, sm: 4 }} flex="1" display="flex" flexDirection="column" gap={1}>
                                                        <Text fontSize="sm" fontWeight="600" color="text" lineClamp={1}>
                                                            {brand.name}
                                                        </Text>

                                                        <Text fontSize="xs" color="muted" fontFamily="mono" letterSpacing="0.1em">
                                                            {brand.code}
                                                        </Text>

                                                        {partner && (
                                                            <HStack gap={1.5} mt={1}>
                                                                <Box
                                                                    w="16px" h="16px" flexShrink={0}
                                                                    borderRadius="sm" overflow="hidden"
                                                                    bg="gray.200" display="flex" alignItems="center" justifyContent="center"
                                                                >
                                                                    <Image
                                                                        src={partnerLogoUrls[partner.logo_image_id]}
                                                                        alt={partner.name}
                                                                        w="full" h="full" objectFit="contain"
                                                                    />
                                                                </Box>
                                                                <Text fontSize="xs" color="muted" lineClamp={1}>
                                                                    {partner.name}
                                                                </Text>
                                                            </HStack>
                                                        )}

                                                        <HStack gap={1} mt={1} wrap="wrap">
                                                            {brand.can_sell_brs && (
                                                                <Box
                                                                    px={2} py={0.5} borderRadius="full"
                                                                    bg={{ _light: "pasture.50", _dark: "pasture.900" }}
                                                                    color={{ _light: "pasture.700", _dark: "pasture.300" }}
                                                                    fontSize="xs" fontWeight="600"
                                                                >
                                                                    {t('brands.brsBadge')}
                                                                </Box>
                                                            )}
                                                            {brand.is_default_brs_brand && (
                                                                <Box
                                                                    px={2} py={0.5} borderRadius="full"
                                                                    bg={{ _light: "warning.50", _dark: "warning.900" }}
                                                                    color={{ _light: "warning.700", _dark: "warning.300" }}
                                                                    fontSize="xs" fontWeight="600"
                                                                >
                                                                    {t('brands.defaultBrsBadge')}
                                                                </Box>
                                                            )}
                                                        </HStack>
                                                    </Box>

                                                    <Separator borderColor="border" />
                                                    <HStack px={{ base: 2, sm: 3 }} py={{ base: 1.5, sm: 2 }} gap={1}>
                                                        <IconButton
                                                            size="xs" variant="ghost" color="muted"
                                                            borderRadius="md" aria-label={t('partnersBrandsDialog.standardsAria')}
                                                            flex="1"
                                                            _hover={{ color: { _light: "pasture.700", _dark: "pasture.300" }, bg: { _light: "pasture.50", _dark: "pasture.900" } }}
                                                            onClick={() => navigate(`/standards?brand=${brand.id}`)}
                                                        >
                                                            <LuRuler />
                                                        </IconButton>

                                                        <IconButton
                                                            size="xs" variant="ghost" color="muted"
                                                            borderRadius="md" aria-label={t('partnersBrandsDialog.editAria')}
                                                            flex="1"
                                                            _hover={{ color: { _light: "pasture.700", _dark: "pasture.300" }, bg: { _light: "pasture.50", _dark: "pasture.900" } }}
                                                            onClick={() => handleEdit(brand)}
                                                        >
                                                            <LuPencil />
                                                        </IconButton>

                                                        <Button
                                                            size="xs"
                                                            variant="ghost"
                                                            borderRadius="md"
                                                            flex="1"
                                                            fontWeight="500"
                                                            color={deletingId === brand.id ? "white" : "muted"}
                                                            bg={deletingId === brand.id ? "red.500" : "transparent"}
                                                            _hover={{
                                                                color: deletingId === brand.id ? "white" : { _light: "red.500", _dark: "red.400" },
                                                                bg: deletingId === brand.id ? "red.600" : { _light: "red.50", _dark: "red.900" },
                                                            }}
                                                            onClick={() => handleDeleteClick(brand.id)}
                                                            onBlur={() => setDeletingId(null)}
                                                        >
                                                            {deletingId === brand.id ? t('partners.confirmButton') : <LuTrash2 />}
                                                        </Button>
                                                    </HStack>
                                                </Flex>
                                            </Box>
                                        );
                                    })}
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

            <PartnerBrandFormDialog
                open={formOpen}
                brand={editingBrand}
                partners={partners}
                defaultPartnerId={partnerFilter || undefined}
                onClose={() => setFormOpen(false)}
                onChange={refetch}
                onSubmit={handleFormSubmit}
                onSuggestCode={suggestBrandCode}
                onGetDefaultBrsBrandInfo={getDefaultBrsBrandInfo}
            />
        </>
    );
}
