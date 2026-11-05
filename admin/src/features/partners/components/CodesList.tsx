import { useState, useMemo } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import { Box, Flex, HStack, Link, Stack, Table, Text, useBreakpointValue } from "@chakra-ui/react";
import { MdDeleteOutline, MdEdit, MdList, MdLockOpen, MdSearch, MdSearchOff, MdOutlineInsights } from "react-icons/md";
import { type CardAction, CardActions, ConfirmDialog, EmptyState, ErrorState, LoadingState, SearchBar, TablePagination } from "@/components/common";
import { AppCombobox, HeaderActionOverlay, toaster } from "@/components/ui";
import { usePageHeader, PageActions, CreateAction } from "@/components/layout";
import { type PartnerBrand, type UpdatePartnerBrandRequest } from "@/features/partners/types";
import { unlockPartnerBrandLogin } from "@/features/partners/api";
import { usePartners } from "@/features/partners/context";
import { useImageURLs } from "@/features/images";
import { ApiError } from "@/lib/api";
import { useLanguage } from "@/i18n";
import { CodeFormDialog, type CodeSubmitData } from "./CodeFormDialog";
import { CodeAnalyticsDialog } from "./CodeAnalyticsDialog";
import { BrandLogo } from "./BrandsList";
import { PartnerLogo } from "./PartnersList";

const PAGE_SIZE = 12;

function TestBadge({ label }: { label: string }) {
    return (
        <Box as="span" px={2} py={1} borderRadius="full" flexShrink={0} textStyle="label"
            bg="secondaryContainer" color="onSecondaryContainer">{label}</Box>
    );
}

// Um ponto sozinho não se lê nem como logins nem como sessões, então o rótulo vai junto.
function Sessions({ count, label }: { count: number; label: string }) {
    return (
        <HStack gap={1} justify="flex-end" title={label}>
            <Box boxSize="2" borderRadius="indicator" flexShrink={0} bg={count > 0 ? "primary" : "border"} />
            <Text as="span" textStyle="body" fontVariantNumeric="tabular-nums" aria-hidden="true">{count}</Text>
            {/* Texto, não aria-label: rótulo em div simples é proibido e alguns leitores o pulam. */}
            <Text as="span" srOnly>{label}</Text>
        </HStack>
    );
}

export function CodesList() {
    usePageHeader('pageTitles.codes');
    return <CodesListContent />;
}

/** A lista sem página em volta: a aba de um parceiro ou marca passa o id, que fixa esse filtro
    e deixa o título para aquela página. */
export function CodesListContent({ partnerId, brandId }: { partnerId?: string; brandId?: string }) {
    const { t, locale } = useLanguage();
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

    const partnerFilter = partnerId ?? searchParams.get("partner") ?? "";
    const brandFilter = brandId ?? searchParams.get("brand") ?? "";

    const setFilter = (key: "partner" | "brand", id: string) => {
        setPage(1);
        const next = new URLSearchParams(searchParams);
        if (id) next.set(key, id);
        else next.delete(key);
        setSearchParams(next);
    };

    const partnersById = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);
    const brandsById = useMemo(() => new Map(allBrands.map((b) => [b.id, b])), [allBrands]);
    // Os códigos de um vendedor podem vender a marca de outro parceiro, então as marcas dele não são a lista a oferecer.
    const brandOptions = useMemo(() => {
        if (!partnerId) return allBrands;
        const sold = new Set(allCodes.filter((c) => c.partner_id === partnerId).map((c) => c.brand_id));
        return allBrands.filter((b) => sold.has(b.id));
    }, [partnerId, allBrands, allCodes]);

    const partnerChoices = useMemo(() => partners.map((p) => ({ value: p.id, label: p.name })), [partners]);
    const brandChoices = useMemo(() => brandOptions.map((b) => ({ value: b.id, label: b.name })), [brandOptions]);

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

    const nameOf = (c: PartnerBrand) => [partnersById.get(c.partner_id)?.name ?? "", brandsById.get(c.brand_id)?.name ?? ""];
    filtered.sort((a, b) => {
        const [pa, ba] = nameOf(a);
        const [pb, bb] = nameOf(b);
        return pa.localeCompare(pb) || ba.localeCompare(bb) || a.code.localeCompare(b.code);
    });
    // A aba de parceiro ou marca já restringe a lista, então só o resto conta como filtro escolhido por quem lê.
    const hasNoCodes = allCodes.every((c) => (!!partnerId && c.partner_id !== partnerId) || (!!brandId && c.brand_id !== brandId));
    const isFiltered = (!partnerId && !!partnerFilter) || (!brandId && !!brandFilter);
    const clearSearch = () => {
        setSearch("");
        setPage(1);
        const next = new URLSearchParams(searchParams);
        if (!partnerId) next.delete("partner");
        if (!brandId) next.delete("brand");
        setSearchParams(next);
    };
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    // Uma exclusão ou sincronização pode esvaziar a última página sob quem lê.
    const currentPage = Math.min(page, totalPages);
    const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    // A aba de um parceiro nomeia cada linha pela marca, então o logo segue o nome.
    const { urls: logoUrls, isResolving: isLogoResolving } = useImageURLs(
        paginated.map((c) => (partnerId ? brandsById.get(c.brand_id) : partnersById.get(c.partner_id))?.logo_image_id),
    );

    const titleOf = (c: PartnerBrand) => (
        <>
            {partnersById.get(c.partner_id)?.name ?? ""} · {brandsById.get(c.brand_id)?.name ?? ""} ·{" "}
            <Text as="span" fontFamily="mono">{c.code}</Text>
        </>
    );

    const errorDescription = (err: unknown): string => {
        if (err instanceof ApiError && err.code === 'partner_brand_exists') return t('codes.pairExistsError');
        if (err instanceof ApiError && err.code === 'brand_code_unavailable') return t('codes.codeInUseError');
        return t('codes.saveErrorDescription');
    };

    const handleAdd = () => { setEditingCode(null); setFormOpen(true); };
    const handleEdit = (c: PartnerBrand) => { setEditingCode(c); setFormOpen(true); };
    // Os logins de um código de teste não são guardados, então a linha abre o próprio código.
    const openRow = (c: PartnerBrand) => (c.is_test ? handleEdit(c) : setAnalyticsCode(c));

    const handleUnlock = async (c: PartnerBrand) => {
        try {
            const { unlocked_until } = await unlockPartnerBrandLogin(c.id);
            const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(new Date(unlocked_until));
            toaster.create({
                title: t('codes.unlockedToast', { code: c.code, time }),
                description: t('codes.unlockedToastBody'),
                type: "success", duration: 6000, closable: true,
            });
        } catch {
            toaster.create({ title: t('codes.unlockErrorToast'), type: "error", duration: 4000, closable: true });
        }
    };

    const handleSubmit = async (data: CodeSubmitData) => {
        try {
            if (editingCode) {
                const changes: UpdatePartnerBrandRequest = {};
                if (data.brand_id !== editingCode.brand_id) changes.brand_id = data.brand_id;
                if (data.code !== editingCode.code) {
                    changes.code = data.code;
                    changes.revoke_sessions = data.revoke_sessions;
                }
                if (data.is_test !== (editingCode.is_test ?? false)) changes.is_test = data.is_test;
                await updateCode(editingCode.id, changes);
            } else {
                await createCode({ partner_id: data.partner_id, brand_id: data.brand_id, code: data.code, is_test: data.is_test });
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

    const isTable = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false;
    const sessionsLabel = (c: PartnerBrand) =>
        c.active_sessions === 1 ? t('codes.activeSessionsOne') : t('codes.activeSessions', { count: c.active_sessions });
    // Um código não tem página própria: o histórico de acesso é o detalhe que a linha abre.
    const menuActions = (c: PartnerBrand): CardAction[] => [
        c.is_test
            ? { key: 'unlock', label: t('codes.unlockAria'), icon: <MdLockOpen />, onSelect: () => void handleUnlock(c) }
            : { key: 'analytics', label: t('brandAnalytics.openAria'), icon: <MdOutlineInsights />, onSelect: () => setAnalyticsCode(c) },
        { key: 'edit', label: t('codes.editAria'), icon: <MdEdit />, onSelect: () => handleEdit(c) },
        { key: 'delete', label: t('codes.deleteAria'), icon: <MdDeleteOutline />, destructive: true, onSelect: () => setDeletingCode(c) },
    ];
    const menu = (c: PartnerBrand) => (
        <Box onClick={(e) => e.stopPropagation()}>
            <CardActions actions={menuActions(c)} />
        </Box>
    );
    const partnerLink = (c: PartnerBrand) => {
        const seller = partnersById.get(c.partner_id);
        if (!seller) return <Text as="span" color="outline">—</Text>;
        return (
            <Link asChild display="inline" color="text" fontWeight="medium" _hover={{ color: "primary" }}>
                <RouterLink to={`/partners/${seller.id}`} onClick={(e) => e.stopPropagation()}>{seller.name}</RouterLink>
            </Link>
        );
    };
    const brandLink = (c: PartnerBrand, strong = false) => {
        const brand = brandsById.get(c.brand_id);
        if (!brand) return <Text as="span" color="outline">—</Text>;
        return (
            <Link asChild display="inline" color={strong ? "text" : "primary"} fontWeight={strong ? "medium" : undefined}>
                <RouterLink to={`/brands/${brand.id}`} onClick={(e) => e.stopPropagation()}>{brand.name}</RouterLink>
            </Link>
        );
    };
    const logo = (c: PartnerBrand) => {
        if (partnerId) {
            const brand = brandsById.get(c.brand_id);
            return brand ? (
                <BrandLogo brand={brand} url={logoUrls[brand.logo_image_id]} isResolving={isLogoResolving(brand.logo_image_id)} />
            ) : null;
        }
        const seller = partnersById.get(c.partner_id);
        return seller ? (
            <PartnerLogo partner={seller} url={logoUrls[seller.logo_image_id]} isResolving={isLogoResolving(seller.logo_image_id)} />
        ) : null;
    };
    const filters = (
        <>
            {!partnerId && (
                <AppCombobox
                    w={{ base: "full", md: "auto" }}
                    minW={{ md: "200px" }}
                    noMatchText={t('common.noMatch')}
                    label={t('codes.partnerFilterLabel')}
                    placeholder={t('codes.allPartnersOption')}
                    emptyOptionLabel={t('codes.allPartnersOption')}
                    value={partnerFilter}
                    onValueChange={(id) => setFilter("partner", id)}
                    options={partnerChoices}
                />
            )}
            {!brandId && (
                <AppCombobox
                    w={{ base: "full", md: "auto" }}
                    minW={{ md: "200px" }}
                    noMatchText={t('common.noMatch')}
                    label={t('codes.brandFilterLabel')}
                    placeholder={t('codes.allBrandsOption')}
                    emptyOptionLabel={t('codes.allBrandsOption')}
                    value={brandFilter}
                    onValueChange={(id) => setFilter("brand", id)}
                    options={brandChoices}
                />
            )}
        </>
    );
    const header = (label: string, end = false) => (
        <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted" textAlign={end ? "end" : undefined}>{label}</Table.ColumnHeader>
    );

    return (
        <>
            {isLoading ? (
                <LoadingState rows={4} columns={["64px", "1fr", "96px"]} />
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

                        {isTable && filters}

                        <CreateAction label={t('codes.addButton')} onClick={handleAdd} />
                    </PageActions>

                    {/* Dois funis lado a lado na app bar não se distinguiam, e lado a lado em 360
                         os dois liam "Todos os…": abaixo de md eles empilham sobre a lista. */}
                    {!isTable && <Stack gap={2} mb={4}>{filters}</Stack>}

                    {filtered.length === 0 ? (
                        hasNoCodes ? (
                            <EmptyState
                                icon={MdList}
                                title={t('codes.emptyTitle')}
                                description={t('codes.emptyDescription')}
                                action={{ label: t('codes.addButton'), onClick: handleAdd }}
                            />
                        ) : (
                            <EmptyState
                                icon={MdSearchOff}
                                title={t('searchBar.noResults')}
                                description={isFiltered ? t('searchBar.noResultsFilterHint') : t('searchBar.noResultsHint')}
                                action={{ label: isFiltered ? t('searchBar.clearFilters') : t('searchBar.clear'), onClick: clearSearch }}
                            />
                        )
                    ) : isTable ? (
                        <Box bg="surface" border="1px solid" borderColor="border" borderRadius="surface" overflowX="auto">
                            <Table.Root>
                                <Table.Header>
                                    <Table.Row bg="surfaceContainer.low">
                                        {/* Uma aba de escopo já nomeia o parceiro ou a marca. */}
                                        {!partnerId && header(t('codes.columnPartner'))}
                                        {!brandId && header(t('codes.columnBrand'))}
                                        {header(t('codes.columnCode'))}
                                        {header(t('codes.columnSessions'), true)}
                                        <Table.ColumnHeader w="56px"><Box srOnly>{t('common.moreActions')}</Box></Table.ColumnHeader>
                                    </Table.Row>
                                </Table.Header>
                                <Table.Body>
                                    {paginated.map((c) => (
                                        <Table.Row key={c.id} data-testid="code-row" cursor="pointer" _hover={{ bg: "surfaceContainer.low" }}
                                            onClick={() => openRow(c)}>
                                            {!partnerId && (
                                                <Table.Cell px={4} py={2}>
                                                    <Flex align="center" gap={3}>{logo(c)}{partnerLink(c)}</Flex>
                                                </Table.Cell>
                                            )}
                                            {!brandId && <Table.Cell px={4} py={2}>{brandLink(c, !!partnerId)}</Table.Cell>}
                                            <Table.Cell px={4} py={2}>
                                                <HStack gap={2}>
                                                    <Text as="span" fontFamily="mono">{c.code}</Text>
                                                    {c.is_test && <TestBadge label={t('codes.testBadge')} />}
                                                </HStack>
                                            </Table.Cell>
                                            <Table.Cell px={4} py={2}><Sessions count={c.active_sessions} label={sessionsLabel(c)} /></Table.Cell>
                                            <Table.Cell px={1} py={2}>{menu(c)}</Table.Cell>
                                        </Table.Row>
                                    ))}
                                </Table.Body>
                            </Table.Root>
                        </Box>
                    ) : (
                        <Stack as="ul" listStyleType="none" gap={0} bg="surface" border="1px solid" borderColor="border" borderRadius="surface" overflow="hidden">
                            {paginated.map((c) => (
                                <Flex as="li" key={c.id} data-testid="code-row" align="center" gap={3} ps={3} pe={1} py={2} cursor="pointer"
                                    _notFirst={{ borderTop: "1px solid", borderColor: "border" }}
                                    onClick={() => openRow(c)}>
                                    {logo(c)}
                                    <Stack gap={0} flex="1" minW={0}>
                                        <Box lineClamp={2}>{partnerId ? brandLink(c, true) : partnerLink(c)}</Box>
                                        <Text textStyle="bodySm" color="muted" truncate>
                                            {!partnerId && !brandId && <>{brandsById.get(c.brand_id)?.name} · </>}
                                            <Text as="span" fontFamily="mono">{c.code}</Text>
                                        </Text>
                                    </Stack>
                                    {c.is_test && <TestBadge label={t('codes.testBadge')} />}
                                    <Sessions count={c.active_sessions} label={sessionsLabel(c)} />
                                    {menu(c)}
                                </Flex>
                            ))}
                        </Stack>
                    )}

                    {filtered.length > 0 && (
                        <TablePagination
                            page={currentPage}
                            totalPages={totalPages}
                            totalRecords={filtered.length}
                            pageSize={PAGE_SIZE}
                            onPageChange={setPage}
                        />
                    )}
                </>
            )}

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
                title={analyticsCode ? titleOf(analyticsCode) : null}
                onClose={() => setAnalyticsCode(null)}
            />

            <ConfirmDialog
                open={!!deletingCode}
                title={t('codes.deleteDialogTitle', { code: deletingCode?.code ?? '' })}
                description={deletingCode?.is_test ? t('codes.deleteTestDialogBody') : t('codes.deleteDialogBody')}
                confirmLabel={t('codes.deleteConfirmButton')}
                isLoading={isDeleting}
                onConfirm={handleDeleteConfirm}
                onClose={() => setDeletingCode(null)}
            />
        </>
    );
}
