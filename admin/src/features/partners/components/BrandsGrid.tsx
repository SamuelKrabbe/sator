import { useState, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
    Box,
    Flex,
    Text,
    Button,
    IconButton,
    Icon,
    Image,
    SimpleGrid,
    HStack,
    Separator,
    Skeleton,
} from "@chakra-ui/react";
import { MdDeleteOutline, MdEdit, MdHideImage, MdLogout, MdStraighten, MdAdd, MdList, MdSearch, MdFilterList, MdOutlineInsights } from "react-icons/md";
import { ConfirmDialog, EmptyState, ErrorState, LoadingState, SearchBar, TablePagination } from "@/components/common";
import { AppSelect, HeaderActionOverlay, toaster } from "@/components/ui";
import { usePageHeader, PageActions } from "@/components/layout";
import {
    type PartnerBrand,
    type PartnerBrandSubmitData,
    usePartners,
    PartnerBrandFormDialog,
    BrandAnalyticsDialog,
} from "@/features/partners";
import { revokeBrandSessions } from "@/features/partners/api/partnerBrands";
import { useImageURLs } from "@/features/images";
import { useLanguage } from "@/i18n";

const PAGE_SIZE = 12;
// Mirrors the mobile (row) card layout: a fixed logo-plate column plus the
// flexible info/actions column, rather than a table's rowHeight/columns.
const CARD_LOADING_COLUMNS = ["90px", "1fr"];

function BrandLogo({ name, url, isResolving }: { name: string; url: string | undefined; isResolving: boolean }) {
    if (isResolving) {
        return <Skeleton h="48px" w="80px" borderRadius="control" flexShrink={0} />;
    }
    if (!url) {
        // No semantic role matches this exact faint step; outlineVariant is
        // the nearest (one step lighter/darker than the old gray.300/600).
        return (
            <Icon color="outlineVariant" boxSize="24px">
                <MdHideImage />
            </Icon>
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
    const [analyticsBrand, setAnalyticsBrand] = useState<PartnerBrand | null>(null);
    const [deletingBrand, setDeletingBrand] = useState<PartnerBrand | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    // A dialog, not the row's two-click confirm: signing out every customer of a
    // brand is not undoable and the action row has no room to say what it does.
    const [revokingBrand, setRevokingBrand] = useState<PartnerBrand | null>(null);
    const [isRevoking, setIsRevoking] = useState(false);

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
    const { urls: logoUrls, isResolving: isLogoResolving } = useImageURLs(paginated.map((b) => b.logo_image_id));
    const { urls: partnerLogoUrls } = useImageURLs(paginated.map((b) => partnersById.get(b.partner_id)?.logo_image_id));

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

    const handleRevokeConfirm = async () => {
        if (!revokingBrand) return;
        setIsRevoking(true);
        try {
            await revokeBrandSessions(revokingBrand.id);
            setRevokingBrand(null);
            toaster.create({
                title: t('partnersBrandsDialog.sessionsRevokedToast'),
                description: t('partnersBrandsDialog.sessionsRevokedDescription'),
                type: "success",
                duration: 4000,
                closable: true,
            });
            // The card shows the session count, so it is stale the moment this lands.
            refetch();
        } catch {
            setRevokingBrand(null);
            toaster.create({
                title: t('partnersBrandsDialog.sessionsRevokeErrorToast'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setIsRevoking(false);
        }
    };

    const handleDeleteConfirm = async () => {
        if (!deletingBrand) return;
        setIsDeleting(true);
        try {
            await removeBrand(deletingBrand.id);
            setDeletingBrand(null);
            toaster.create({
                title: t('partnersBrandsDialog.removedToast'),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch {
            setDeletingBrand(null);
            toaster.create({
                title: t('partnersBrandsDialog.removeErrorToast'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <>
            <Box flex="1" minH="full" bg="bg">
                <Box px={{ base: 4, md: 8 }} py={{ base: 4, md: 8 }}>
                    {isLoading ? (
                        <LoadingState rows={4} rowHeight="112px" columns={CARD_LOADING_COLUMNS} />
                    ) : error ? (
                        <ErrorState message={t('brands.loadError')} onRetry={refetch} />
                    ) : (
                        <>
                            <PageActions>
                                <HeaderActionOverlay icon={<MdSearch />} label={t('brands.searchPlaceholder')} closeLabel={t('common.close')}>
                                    <Box minW={{ md: "200px" }} w={{ base: "full", md: "auto" }}>
                                        <SearchBar
                                            value={search}
                                            placeholder={t('brands.searchPlaceholder')}
                                            onChange={(val) => { setSearch(val); setPage(1); }}
                                        />
                                    </Box>
                                </HeaderActionOverlay>

                                <HeaderActionOverlay icon={<MdFilterList />} label={t('brands.partnerFilterLabel')} closeLabel={t('common.close')}>
                                    <AppSelect
                                        w={{ base: "full", md: "auto" }}
                                        minW={{ md: "180px" }}
                                        label={t('brands.partnerFilterLabel')}
                                        placeholder={t('brands.allPartnersOption')}
                                        emptyOptionLabel={t('brands.allPartnersOption')}
                                        value={partnerFilter}
                                        onValueChange={setPartnerFilter}
                                        options={partners.map((p) => ({ value: p.id, label: p.name }))}
                                    />
                                </HeaderActionOverlay>

                                <Button
                                    bg="primary"
                                    color="onPrimary"
                                    size="md"
                                    textStyle="label"
                                    flexShrink={0}
                                    _hover={{ bg: "primaryHover" }}
                                    onClick={handleAdd}
                                >
                                    <MdAdd />
                                    <Box as="span" display={{ base: "none", md: "inline" }}>
                                        {t('partnersBrandsDialog.addButton')}
                                    </Box>
                                </Button>
                            </PageActions>

                            {paginated.length === 0 ? (
                                <EmptyState icon={MdList} title={t('brands.emptyState')} />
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
                                                borderRadius="surface"
                                                overflow="hidden"
                                                display="flex"
                                                flexDirection={{ base: "row", sm: "column" }}
                                                transition="box-shadow 0.15s, border-color 0.15s"
                                                _hover={{ shadow: "md", borderColor: "primary" }}
                                            >
                                                <Flex
                                                    data-testid="brand-logo-plate"
                                                    align="center"
                                                    justify="center"
                                                    // A fixed light plate in both modes: brand artwork is dark ink that cannot be
                                                    // recoloured and vanishes on a dark plate.
                                                    bg="logoPlate"
                                                    w={{ base: "90px", sm: "auto" }}
                                                    h={{ base: "auto", sm: "100px" }}
                                                    p={3}
                                                    borderBottom={{ base: "none", sm: "1px solid" }}
                                                    borderRight={{ base: "1px solid", sm: "none" }}
                                                    borderColor="border"
                                                    flexShrink={0}
                                                >
                                                    <BrandLogo
                                                        name={brand.name}
                                                        url={logoUrls[brand.logo_image_id]}
                                                        isResolving={isLogoResolving(brand.logo_image_id)}
                                                    />
                                                </Flex>

                                                <Flex direction="column" flex="1" minW={0}>
                                                    <Box p={{ base: 3, sm: 4 }} flex="1" display="flex" flexDirection="column" gap={1}>
                                                        <Text textStyle="cardTitle" color="text" lineClamp={1}>
                                                            {brand.name}
                                                        </Text>

                                                        <Text textStyle="bodySm" color="muted" fontFamily="mono">
                                                            {brand.code}
                                                        </Text>

                                                        {/* A bare dot and a number read as neither logins
                                                            nor sessions, so the row says which it is. */}
                                                        <HStack gap={1}>
                                                            <Box
                                                                boxSize="2"
                                                                borderRadius="indicator"
                                                                flexShrink={0}
                                                                bg={brand.active_sessions > 0 ? "primary" : "border"}
                                                            />
                                                            <Text textStyle="label" color="muted" lineClamp={1}>
                                                                {brand.active_sessions === 1
                                                                    ? t('brands.activeSessionsOne')
                                                                    : t('brands.activeSessions', { count: brand.active_sessions })}
                                                            </Text>
                                                        </HStack>

                                                        {partner && (
                                                            <HStack gap={1} mt={1}>
                                                                <Box
                                                                    w="16px" h="16px" flexShrink={0}
                                                                    borderRadius="control" overflow="hidden"
                                                                    bg="logoPlate" display="flex" alignItems="center" justifyContent="center"
                                                                >
                                                                    <Image
                                                                        src={partnerLogoUrls[partner.logo_image_id]}
                                                                        alt={partner.name}
                                                                        w="full" h="full" objectFit="contain"
                                                                    />
                                                                </Box>
                                                                <Text textStyle="bodySm" color="muted" lineClamp={1}>
                                                                    {partner.name}
                                                                </Text>
                                                            </HStack>
                                                        )}

                                                        <HStack gap={1} mt={1} wrap="wrap">
                                                            {brand.can_sell_brs && (
                                                                <Box
                                                                    px={2} py={1} borderRadius="full"
                                                                    bg="primaryContainer"
                                                                    color="onPrimaryContainer"
                                                                    textStyle="label"
                                                                >
                                                                    {t('brands.brsBadge')}
                                                                </Box>
                                                            )}
                                                            {brand.is_default_brs_brand && (
                                                                <Box
                                                                    px={2} py={1} borderRadius="full"
                                                                    bg="warningContainer"
                                                                    color="onWarningContainer"
                                                                    textStyle="label"
                                                                >
                                                                    {t('brands.defaultBrsBadge')}
                                                                </Box>
                                                            )}
                                                        </HStack>
                                                    </Box>

                                                    <Separator borderColor="border" />
                                                    <HStack px={{ base: 2, sm: 3 }} py={{ base: 1, sm: 2 }} gap={1}>
                                                        <IconButton
                                                            size="xs" variant="ghost" color="muted"
                                                            borderRadius="control" aria-label={t('partnersBrandsDialog.standardsAria')}
                                                            flex="1"
                                                            _hover={{ color: "onPrimaryContainer", bg: "primaryContainer" }}
                                                            onClick={() => navigate(`/standards?brand=${brand.id}`)}
                                                        >
                                                            <MdStraighten />
                                                        </IconButton>

                                                        <IconButton
                                                            size="xs" variant="ghost" color="muted"
                                                            borderRadius="control" aria-label={t('brandAnalytics.openAria')}
                                                            flex="1"
                                                            _hover={{ color: "onPrimaryContainer", bg: "primaryContainer" }}
                                                            onClick={() => setAnalyticsBrand(brand)}
                                                        >
                                                            <MdOutlineInsights />
                                                        </IconButton>

                                                        <IconButton
                                                            size="xs" variant="ghost" color="muted"
                                                            borderRadius="control"
                                                            flex="1"
                                                            aria-label={t('partnersBrandsDialog.revokeSessionsAria')}
                                                            disabled={brand.active_sessions === 0}
                                                            _hover={{ color: "onWarningContainer", bg: "warningContainer" }}
                                                            onClick={() => setRevokingBrand(brand)}
                                                        >
                                                            <MdLogout />
                                                        </IconButton>

                                                        <IconButton
                                                            size="xs" variant="ghost" color="muted"
                                                            borderRadius="control" aria-label={t('partnersBrandsDialog.editAria')}
                                                            flex="1"
                                                            _hover={{ color: "onPrimaryContainer", bg: "primaryContainer" }}
                                                            onClick={() => handleEdit(brand)}
                                                        >
                                                            <MdEdit />
                                                        </IconButton>

                                                        <IconButton
                                                            size="xs" variant="ghost" color="muted"
                                                            borderRadius="control"
                                                            flex="1"
                                                            aria-label={t('partnersBrandsDialog.deleteAria')}
                                                            _hover={{ color: "danger", bg: "dangerContainer" }}
                                                            onClick={() => setDeletingBrand(brand)}
                                                        >
                                                            <MdDeleteOutline />
                                                        </IconButton>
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

            <BrandAnalyticsDialog brand={analyticsBrand} onClose={() => setAnalyticsBrand(null)} />

            <ConfirmDialog
                open={!!revokingBrand}
                tone="warning"
                title={t('partnersBrandsDialog.revokeDialogTitle', { name: revokingBrand?.name ?? '' })}
                description={
                    revokingBrand?.active_sessions === 1
                        ? t('partnersBrandsDialog.revokeDialogCountOne')
                        : t('partnersBrandsDialog.revokeDialogCount', {
                            count: String(revokingBrand?.active_sessions ?? 0),
                        })
                }
                detail={`${t('partnersBrandsDialog.revokeDialogBody')} ${t('partnersBrandsDialog.revokeDialogCodeNote', { code: revokingBrand?.code ?? '' })}`}
                confirmLabel={t('partnersBrandsDialog.revokeConfirmButton')}
                isLoading={isRevoking}
                onConfirm={handleRevokeConfirm}
                onClose={() => setRevokingBrand(null)}
            />

            <ConfirmDialog
                open={!!deletingBrand}
                title={t('partnersBrandsDialog.deleteDialogTitle', { name: deletingBrand?.name ?? '' })}
                description={t('partnersBrandsDialog.deleteDialogBody')}
                confirmLabel={t('partners.confirmButton')}
                isLoading={isDeleting}
                onConfirm={handleDeleteConfirm}
                onClose={() => setDeletingBrand(null)}
            />
        </>
    );
}
