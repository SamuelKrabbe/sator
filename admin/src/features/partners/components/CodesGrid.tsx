import { useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
    Box,
    Flex,
    Text,
    Button,
    Icon,
    Image,
    SimpleGrid,
    HStack,
    Separator,
    Skeleton,
} from "@chakra-ui/react";
import { MdDeleteOutline, MdEdit, MdHideImage, MdAdd, MdList, MdSearch, MdFilterList, MdOutlineInsights } from "react-icons/md";
import { CardActions, ConfirmDialog, EmptyState, ErrorState, LoadingState, SearchBar, TablePagination } from "@/components/common";
import { AppSelect, HeaderActionOverlay, toaster } from "@/components/ui";
import { usePageHeader, PageActions } from "@/components/layout";
import {
    type PartnerBrand,
    type UpdatePartnerBrandRequest,
    type CodeSubmitData,
    usePartners,
    CodeFormDialog,
    CodeAnalyticsDialog,
} from "@/features/partners";
import { useImageURLs } from "@/features/images";
import { ApiError } from "@/lib/api";
import { logoPlateBg } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";

const PAGE_SIZE = 12;
// Mirrors the mobile (row) card layout: a fixed logo-plate column plus the
// flexible info/actions column, rather than a table's rowHeight/columns.
const CARD_LOADING_COLUMNS = ["90px", "1fr"];

function SellerLogo({ name, url, isResolving }: { name: string; url: string | undefined; isResolving: boolean }) {
    if (isResolving) {
        return <Skeleton h="48px" w="80px" borderRadius="control" flexShrink={0} />;
    }
    if (!url) {
        return (
            <Icon color="outlineVariant" boxSize="24px">
                <MdHideImage />
            </Icon>
        );
    }
    return <Image src={url} alt={name} maxH="48px" maxW="80px" objectFit="contain" />;
}

export function CodesGrid() {
    usePageHeader('pageTitles.codes');
    const { t } = useLanguage();
    const {
        partners,
        allBrands,
        allCodes,
        isCodesLoading: isLoading,
        error,
        createCode,
        updateCode,
        removeCode,
        refetchCodes: refetch,
        suggestCode,
    } = usePartners();

    const [searchParams, setSearchParams] = useSearchParams();
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [formOpen, setFormOpen] = useState(false);
    const [editingCode, setEditingCode] = useState<PartnerBrand | null>(null);
    const [analyticsCode, setAnalyticsCode] = useState<PartnerBrand | null>(null);
    const [deletingCode, setDeletingCode] = useState<PartnerBrand | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const partnerFilter = searchParams.get("partner") ?? "";
    const brandFilter = searchParams.get("brand") ?? "";

    const setFilter = (key: "partner" | "brand", id: string) => {
        setPage(1);
        const next = new URLSearchParams(searchParams);
        if (id) next.set(key, id);
        else next.delete(key);
        setSearchParams(next);
    };

    const partnersById = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);
    const brandsById = useMemo(() => new Map(allBrands.map((b) => [b.id, b])), [allBrands]);

    const filtered = allCodes.filter((c) => {
        if (partnerFilter && c.partner_id !== partnerFilter) return false;
        if (brandFilter && c.brand_id !== brandFilter) return false;
        const term = search.toLowerCase();
        return (
            c.code.includes(term) ||
            (partnersById.get(c.partner_id)?.name ?? "").toLowerCase().includes(term) ||
            (brandsById.get(c.brand_id)?.name ?? "").toLowerCase().includes(term)
        );
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const { urls: sellerLogoUrls, isResolving: isLogoResolving } = useImageURLs(
        paginated.map((c) => partnersById.get(c.partner_id)?.logo_image_id),
    );

    const titleOf = (c: PartnerBrand) =>
        `${partnersById.get(c.partner_id)?.name ?? ""} · ${brandsById.get(c.brand_id)?.name ?? ""}`;

    const errorDescription = (err: unknown): string => {
        if (err instanceof ApiError && err.code === 'partner_brand_exists') return t('codes.pairExistsError');
        if (err instanceof ApiError && err.code === 'brand_code_unavailable') return t('codes.codeInUseError');
        return t('codes.saveErrorDescription');
    };

    const handleAdd = () => { setEditingCode(null); setFormOpen(true); };
    const handleEdit = (c: PartnerBrand) => { setEditingCode(c); setFormOpen(true); };

    const handleSubmit = async (data: CodeSubmitData) => {
        try {
            if (editingCode) {
                const changes: UpdatePartnerBrandRequest = {};
                if (data.brand_id !== editingCode.brand_id) changes.brand_id = data.brand_id;
                if (data.code !== editingCode.code) {
                    changes.code = data.code;
                    changes.revoke_sessions = data.revoke_sessions;
                }
                await updateCode(editingCode.id, changes);
            } else {
                await createCode({ partner_id: data.partner_id, brand_id: data.brand_id, code: data.code });
            }
            toaster.create({ title: editingCode ? t('codes.updatedToast') : t('codes.addedToast'), type: "success", duration: 3000, closable: true });
        } catch (err) {
            toaster.create({
                title: editingCode ? t('codes.updateErrorToast') : t('codes.addErrorToast'),
                description: errorDescription(err),
                type: "error",
                duration: 4000,
                closable: true,
            });
            throw err;
        }
    };

    const handleDeleteConfirm = async () => {
        if (!deletingCode) return;
        setIsDeleting(true);
        try {
            await removeCode(deletingCode.id);
            setDeletingCode(null);
            toaster.create({ title: t('codes.removedToast'), type: "success", duration: 3000, closable: true });
        } catch {
            setDeletingCode(null);
            toaster.create({ title: t('codes.removeErrorToast'), type: "error", duration: 4000, closable: true });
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
                        <ErrorState message={t('codes.loadError')} onRetry={refetch} />
                    ) : (
                        <>
                            <PageActions>
                                <HeaderActionOverlay icon={<MdSearch />} label={t('codes.searchPlaceholder')} closeLabel={t('common.close')}>
                                    <Box minW={{ md: "200px" }} w={{ base: "full", md: "auto" }}>
                                        <SearchBar
                                            value={search}
                                            placeholder={t('codes.searchPlaceholder')}
                                            onChange={(val) => { setSearch(val); setPage(1); }}
                                        />
                                    </Box>
                                </HeaderActionOverlay>

                                {/* Four actions overflow the 52px row until xl: at 768 they pushed the title
                                    out and the add button off-screen. */}
                                <HeaderActionOverlay icon={<MdFilterList />} label={t('codes.partnerFilterLabel')} closeLabel={t('common.close')} inlineFrom="xl">
                                    <AppSelect
                                        w={{ base: "full", xl: "auto" }}
                                        minW={{ xl: "200px" }}
                                        label={t('codes.partnerFilterLabel')}
                                        placeholder={t('codes.allPartnersOption')}
                                        emptyOptionLabel={t('codes.allPartnersOption')}
                                        value={partnerFilter}
                                        onValueChange={(id) => setFilter("partner", id)}
                                        options={partners.map((p) => ({ value: p.id, label: p.name }))}
                                    />
                                </HeaderActionOverlay>

                                <HeaderActionOverlay icon={<MdFilterList />} label={t('codes.brandFilterLabel')} closeLabel={t('common.close')} inlineFrom="xl">
                                    <AppSelect
                                        w={{ base: "full", xl: "auto" }}
                                        minW={{ xl: "200px" }}
                                        label={t('codes.brandFilterLabel')}
                                        placeholder={t('codes.allBrandsOption')}
                                        emptyOptionLabel={t('codes.allBrandsOption')}
                                        value={brandFilter}
                                        onValueChange={(id) => setFilter("brand", id)}
                                        options={allBrands.map((b) => ({ value: b.id, label: b.name }))}
                                    />
                                </HeaderActionOverlay>

                                <Button
                                    bg="primary"
                                    color="onPrimary"
                                    size="md"
                                    textStyle="label"
                                    flexShrink={0}
                                    // Square while icon-only, so four actions still leave the title whole at 360.
                                    minW="44px"
                                    px={{ base: 0, md: 4 }}
                                    _hover={{ bg: "primaryHover" }}
                                    onClick={handleAdd}
                                >
                                    <MdAdd />
                                    <Box as="span" display={{ base: "none", md: "inline" }}>
                                        {t('codes.addButton')}
                                    </Box>
                                </Button>
                            </PageActions>

                            {paginated.length === 0 ? (
                                <EmptyState icon={MdList} title={t('codes.emptyState')} />
                            ) : (
                                <SimpleGrid columns={{ base: 1, sm: 2, md: 3, lg: 4 }} gap={4}>
                                    {paginated.map((c) => {
                                        const seller = partnersById.get(c.partner_id);
                                        const brand = brandsById.get(c.brand_id);
                                        return (
                                            <Box
                                                key={c.id}
                                                data-testid="code-card"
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
                                                    align="center"
                                                    justify="center"
                                                    bg={logoPlateBg(seller?.logo_plate)}
                                                    w={{ base: "90px", sm: "auto" }}
                                                    h={{ base: "auto", sm: "100px" }}
                                                    p={3}
                                                    borderBottom={{ base: "none", sm: "1px solid" }}
                                                    borderRight={{ base: "1px solid", sm: "none" }}
                                                    borderColor="border"
                                                    flexShrink={0}
                                                >
                                                    <SellerLogo
                                                        name={seller?.name ?? ""}
                                                        url={seller ? sellerLogoUrls[seller.logo_image_id] : undefined}
                                                        isResolving={!!seller && isLogoResolving(seller.logo_image_id)}
                                                    />
                                                </Flex>

                                                <Flex direction="column" flex="1" minW={0}>
                                                    <Box p={{ base: 3, sm: 4 }} flex="1" display="flex" flexDirection="column" gap={1}>
                                                        <Text textStyle="cardTitle" color="text" lineClamp={1}>
                                                            {seller?.name}
                                                        </Text>

                                                        <Text textStyle="bodySm" color="muted" lineClamp={1}>
                                                            {brand?.name}
                                                        </Text>

                                                        <Text textStyle="bodySm" color="muted" fontFamily="mono">
                                                            {c.code}
                                                        </Text>

                                                        {/* A bare dot and a number read as neither logins
                                                            nor sessions, so the row says which it is. */}
                                                        <HStack gap={1}>
                                                            <Box
                                                                boxSize="2"
                                                                borderRadius="indicator"
                                                                flexShrink={0}
                                                                bg={c.active_sessions > 0 ? "primary" : "border"}
                                                            />
                                                            <Text textStyle="label" color="muted" lineClamp={1}>
                                                                {c.active_sessions === 1
                                                                    ? t('codes.activeSessionsOne')
                                                                    : t('codes.activeSessions', { count: c.active_sessions })}
                                                            </Text>
                                                        </HStack>
                                                    </Box>

                                                    <Separator borderColor="border" />
                                                    <CardActions
                                                        primary={{
                                                            key: 'analytics',
                                                            label: t('brandAnalytics.openAria'),
                                                            icon: <MdOutlineInsights />,
                                                            onSelect: () => setAnalyticsCode(c),
                                                        }}
                                                        actions={[
                                                            {
                                                                key: 'edit',
                                                                label: t('codes.editAria'),
                                                                icon: <MdEdit />,
                                                                onSelect: () => handleEdit(c),
                                                            },
                                                            {
                                                                key: 'delete',
                                                                label: t('codes.deleteAria'),
                                                                icon: <MdDeleteOutline />,
                                                                destructive: true,
                                                                onSelect: () => setDeletingCode(c),
                                                            },
                                                        ]}
                                                    />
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

            <CodeFormDialog
                open={formOpen}
                code={editingCode}
                partners={partners}
                brands={allBrands}
                defaultPartnerId={partnerFilter || undefined}
                defaultBrandId={brandFilter || undefined}
                onClose={() => setFormOpen(false)}
                onSubmit={handleSubmit}
                onSuggestCode={suggestCode}
            />

            <CodeAnalyticsDialog
                code={analyticsCode}
                title={analyticsCode ? titleOf(analyticsCode) : ""}
                onClose={() => setAnalyticsCode(null)}
            />

            <ConfirmDialog
                open={!!deletingCode}
                title={t('codes.deleteDialogTitle', { code: deletingCode?.code ?? '' })}
                description={t('codes.deleteDialogBody')}
                confirmLabel={t('partners.confirmButton')}
                isLoading={isDeleting}
                onConfirm={handleDeleteConfirm}
                onClose={() => setDeletingCode(null)}
            />
        </>
    );
}
