import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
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
import { MdDeleteOutline, MdEdit, MdHideImage, MdOpenInNew, MdPowerSettingsNew, MdPowerOff, MdLocalOffer, MdKey, MdAdd, MdList, MdSearch } from "react-icons/md";
import { CardActions, ConfirmDialog, EmptyState, ErrorState, LoadingState, LogoPreviewDialog, SearchBar, TablePagination } from "@/components/common";
import { HeaderActionOverlay, toaster } from "@/components/ui";
import { usePageHeader, PageActions } from "@/components/layout";
import {
  type PartnerResponse,
  type PartnerSubmitData,
  usePartners,
  PartnerDialog,
} from "@/features/partners";
import { useImageURLs } from "@/features/images";
import { ApiError } from "@/lib/api";
import { logoPlateBg, type LogoPlate } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";

const PAGE_SIZE = 12;
// Mirrors the mobile (row) card layout: a fixed logo-plate column plus the
// flexible info/actions column, rather than a table's rowHeight/columns.
const CARD_LOADING_COLUMNS = ["90px", "1fr"];

// Three states, not two: an unresolved URL held a placeholder that then swapped
// for the real logo, and that swap was the flicker.
function PartnerLogo({ name, url, isResolving }: { name: string; url: string | undefined; isResolving: boolean }) {
    const box = {
        h: { base: "48px", sm: "72px" },
        w: { base: "70px", sm: "140px" },
    };

    if (isResolving) {
        return <Skeleton {...box} borderRadius="control" flexShrink={0} />;
    }

    if (!url) {
        return (
            <Flex {...box} align="center" justify="center" flexShrink={0}>
                <Icon color="outlineVariant" boxSize="24px">
                    <MdHideImage />
                </Icon>
            </Flex>
        );
    }

    return (
        <Flex {...box} align="center" justify="center" flexShrink={0}>
            <Image src={url} alt={name} maxH="full" maxW="full" objectFit="contain" />
        </Flex>
    );
}

export function PartnersGrid() {
    usePageHeader('pageTitles.partners');
    const { t } = useLanguage();
    const { partners, allBrands, allCodes, isLoading, error, create, update, remove, refetch } = usePartners();
    // Counted from the live lists: the partner payload's counts only refresh on a `partners` event.
    const { brandCounts, codeCounts } = useMemo(() => {
        const brandCounts = new Map<string, number>();
        const codeCounts = new Map<string, number>();
        for (const b of allBrands) brandCounts.set(b.partner_id, (brandCounts.get(b.partner_id) ?? 0) + 1);
        for (const c of allCodes) codeCounts.set(c.partner_id, (codeCounts.get(c.partner_id) ?? 0) + 1);
        return { brandCounts, codeCounts };
    }, [allBrands, allCodes]);
    const navigate = useNavigate();
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingPartner, setEditingPartner] = useState<PartnerResponse | null>(null);
    const [previewPartnerId, setPreviewPartnerId] = useState<string | null>(null);
    const [deletingPartner, setDeletingPartner] = useState<PartnerResponse | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [togglingId, setTogglingId] = useState<string | null>(null);
    // Keyed by id, not a single boolean: the optimistic value has to survive
    // the provider's own state patch landing mid-flight.
    const [optimisticActive, setOptimisticActive] = useState<Record<string, boolean>>({});

    const filtered: PartnerResponse[] = partners.filter((p: PartnerResponse) =>
        p.name?.toLowerCase().includes(search.toLowerCase()) ||
        p.slug?.toLowerCase().includes(search.toLowerCase())
    );

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    // Resolve every visible partner's logo in one batched request rather than
    // one request per card.
    const { urls: logoUrls, isResolving: isLogoResolving } = useImageURLs(paginated.map((p) => p.logo_image_id));

    // Derived, not held: a saved plate has to repaint the open preview, and a
    // captured copy would go on showing the old one.
    const previewPartner = partners.find((p) => p.id === previewPartnerId) ?? null;

    const handlePlateChange = async (plate: LogoPlate) => {
        if (!previewPartner) return;
        try {
            await update(previewPartner.id, { logo_plate: plate });
            refetch();
        } catch {
            toaster.create({
                title: t('partners.updateErrorToast'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        }
    };

    const handleSubmit = async (data: PartnerSubmitData) => {
        const payload = {
            ...data,
            website_url: data.website_url || undefined,
            description: data.description || undefined,
        };
        try {
            if (editingPartner) {
                // An emptied field must reach the API as "", which clears it; omitted keeps the old value.
                await update(editingPartner.id, data);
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
            toaster.create({
                title: editingPartner ? t('partners.updateErrorToast') : t('partners.addErrorToast'),
                description: err instanceof ApiError && err.code === 'slug_unavailable'
                    ? t('partners.slugInUseError')
                    : t('partners.saveErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            throw err;
        }
    };

    const handleAdd = () => { setEditingPartner(null); setDialogOpen(true); };
    const handleEdit = (partner: PartnerResponse) => { setEditingPartner(partner); setDialogOpen(true); };

    const handleToggleActive = async (partner: PartnerResponse) => {
        if (togglingId) return;
        const next = !partner.is_active;
        setTogglingId(partner.id);
        setOptimisticActive((prev) => ({ ...prev, [partner.id]: next }));
        try {
            await update(partner.id, { is_active: next });
            toaster.create({
                title: next ? t('partners.activatedToast') : t('partners.deactivatedToast'),
                description: next
                    ? t('partners.activatedDescription', { name: partner.name })
                    : t('partners.deactivatedDescription', { name: partner.name }),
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
        } finally {
            // The provider already patched the row on success; a held override would mask later server changes.
            setOptimisticActive((prev) => {
                const rest = { ...prev };
                delete rest[partner.id];
                return rest;
            });
            setTogglingId(null);
        }
    };

    const handleDeleteConfirm = async () => {
        if (!deletingPartner) return;
        const partner = deletingPartner;
        setIsDeleting(true);
        try {
            await remove(partner.id);
            setDeletingPartner(null);
            toaster.create({
                title: t('partners.removedToast'),
                description: t('partners.removedDescription', { name: partner.name }),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch (err) {
            setDeletingPartner(null);
            toaster.create({
                title: t('partners.removeErrorToast'),
                description: err instanceof ApiError && err.code === 'brand_resold'
                    ? t('partners.resoldError')
                    : err instanceof ApiError && err.code === 'partner_is_credited'
                        ? t('partners.creditedError')
                        : t('partners.removeErrorDescription'),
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
                        <ErrorState message={t('partners.loadError')} onRetry={refetch} />
                    ) : (
                        <>
                            <PageActions>
                                <HeaderActionOverlay icon={<MdSearch />} label={t('partners.searchPlaceholder')} closeLabel={t('common.close')}>
                                    <Box minW={{ md: "200px" }} w={{ base: "full", md: "auto" }}>
                                        <SearchBar
                                            value={search}
                                            placeholder={t('partners.searchPlaceholder')}
                                            onChange={(val) => { setSearch(val); setPage(1); }}
                                        />
                                    </Box>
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
                                        {t('partners.addButton')}
                                    </Box>
                                </Button>
                            </PageActions>

                            {/* Cards */}
                            {paginated.length === 0 ? (
                                <EmptyState icon={MdList} title={t('partners.emptyState')} />
                            ) : (
                                <SimpleGrid columns={{ base: 1, sm: 2, md: 3, lg: 4 }} gap={4}>
                                    {paginated.map((partner) => {
                                    const isActive = optimisticActive[partner.id] ?? partner.is_active;
                                    return (
                                        <Box
                                            key={partner.id}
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
                                            {/* Logo area */}
                                            <Flex
                                                as="button"
                                                aria-label={t('logoPreview.openAria', { name: partner.name })}
                                                onClick={() => setPreviewPartnerId(partner.id)}
                                                cursor="pointer"
                                                align="center"
                                                justify="center"
                                                // Which plate is the partner's own choice: artwork is fixed ink that cannot be
                                                // recoloured, and a light wordmark disappears on the light one.
                                                bg={logoPlateBg(partner.logo_plate)}
                                                w={{ base: "90px", sm: "auto" }}
                                                h={{ base: "auto", sm: "100px" }}
                                                p={3}
                                                borderBottom={{ base: "none", sm: "1px solid" }}
                                                borderRight={{ base: "1px solid", sm: "none" }}
                                                borderColor="border"
                                                flexShrink={0}
                                            >
                                                <PartnerLogo
                                                    name={partner.name}
                                                    url={logoUrls[partner.logo_image_id]}
                                                    isResolving={isLogoResolving(partner.logo_image_id)}
                                                />
                                            </Flex>

                                            {/* Wrapper for Info + Actions */}
                                            <Flex direction="column" flex="1" minW={0}>
                                                {/* Info */}
                                                <Box
                                                    data-testid={`partner-info-${partner.id}`}
                                                    p={{ base: 3, sm: 4 }}
                                                    flex="1"
                                                    display="flex"
                                                    flexDirection="column"
                                                    gap={1}
                                                    opacity={isActive ? 1 : 0.6}
                                                >
                                                    <Flex justify="space-between" align="flex-start" gap={2}>
                                                        <Text textStyle="cardTitle" color="text" lineClamp={3}>
                                                            {partner.name}
                                                        </Text>
                                                        <Box
                                                            data-testid={`partner-status-${partner.id}`}
                                                            px={2}
                                                            py={1}
                                                            borderRadius="full"
                                                            flexShrink={0}
                                                            textStyle="label"
                                                            bg={isActive ? "secondaryContainer" : "warningContainer"}
                                                            color={isActive ? "onSecondaryContainer" : "onWarningContainer"}
                                                        >
                                                            {isActive ? t('partners.activeStatus') : t('partners.inactiveStatus')}
                                                        </Box>
                                                    </Flex>

                                                    {partner.description && (
                                                        <Text textStyle="bodySm" color="muted" lineClamp={{ base: 1, sm: 2 }}>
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
                                                                textStyle="bodySm"
                                                                color="primary"
                                                                display="inline-flex"
                                                                alignItems="center"
                                                                gap={1}
                                                                _hover={{ color: "primary.hover", textDecoration: "underline" }}
                                                                maxW="full"
                                                            >
                                                                <Box as="span" display="flex" flexShrink={0}>
                                                                    <MdOpenInNew size={10} />
                                                                </Box>

                                                                <Box as="span" overflow="hidden" textOverflow="ellipsis" whiteSpace="nowrap">
                                                                    {new URL(partner.website_url).hostname.replace(/^www\./, "")}
                                                                </Box>
                                                            </Text>
                                                        </a>
                                                    )}

                                                {/* Brands Count Meta Badge */}
                                                <HStack gap={1} color="muted" textStyle="label" mt={1}>
                                                    <MdLocalOffer size={12} />
                                                    <Text>
                                                        {brandCounts.get(partner.id) ?? 0} {brandCounts.get(partner.id) === 1 ? t('partners.brandSingular') : t('partners.brandPlural')}
                                                    </Text>
                                                </HStack>
                                                <HStack gap={1} color="muted" textStyle="label">
                                                    <MdKey size={12} />
                                                    <Text>
                                                        {codeCounts.get(partner.id) ?? 0} {codeCounts.get(partner.id) === 1 ? t('partners.codeSingular') : t('partners.codePlural')}
                                                    </Text>
                                                </HStack>
                                                </Box>

                                                {/* Actions */}
                                                <Separator borderColor="border" />
                                                <CardActions
                                                    primary={{
                                                        key: 'brands',
                                                        label: t('partners.brandsAria'),
                                                        icon: <MdLocalOffer />,
                                                        onSelect: () => navigate(`/brands?partner=${partner.id}`),
                                                    }}
                                                    secondary={{
                                                        key: 'codes',
                                                        label: t('partners.codesAria'),
                                                        icon: <MdKey />,
                                                        onSelect: () => navigate(`/codes?partner=${partner.id}`),
                                                    }}
                                                    actions={[
                                                        {
                                                            key: 'edit',
                                                            label: t('partners.editAria'),
                                                            icon: <MdEdit />,
                                                            disabled: togglingId === partner.id,
                                                            onSelect: () => handleEdit(partner),
                                                        },
                                                        {
                                                            key: 'toggle',
                                                            label: isActive ? t('partners.deactivateAria') : t('partners.activateAria'),
                                                            icon: isActive ? <MdPowerOff /> : <MdPowerSettingsNew />,
                                                            disabled: togglingId !== null,
                                                            onSelect: () => handleToggleActive(partner),
                                                        },
                                                        {
                                                            key: 'delete',
                                                            label: t('partners.deleteAria'),
                                                            icon: <MdDeleteOutline />,
                                                            destructive: true,
                                                            disabled: togglingId === partner.id,
                                                            onSelect: () => setDeletingPartner(partner),
                                                        },
                                                    ]}
                                                />
                                            </Flex>
                                        </Box>
                                    );})}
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

            <LogoPreviewDialog
                open={!!previewPartner}
                name={previewPartner?.name ?? ''}
                imageId={previewPartner?.logo_image_id}
                plate={previewPartner?.logo_plate ?? 'light'}
                onClose={() => setPreviewPartnerId(null)}
                onPlateChange={handlePlateChange}
            />

            <ConfirmDialog
                open={!!deletingPartner}
                title={t('partners.deleteDialogTitle', { name: deletingPartner?.name ?? '' })}
                description={t('partners.deleteDialogBody')}
                confirmLabel={t('partners.confirmButton')}
                isLoading={isDeleting}
                onConfirm={handleDeleteConfirm}
                onClose={() => setDeletingPartner(null)}
            />

            <PartnerDialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                onSubmit={handleSubmit}
                partner={editingPartner}
            />
        </>
    );
}
