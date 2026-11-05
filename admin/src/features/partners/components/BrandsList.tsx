import { useMemo, useState } from "react";
import { Link as RouterLink, useNavigate, useSearchParams } from "react-router-dom";
import { Box, Flex, HStack, Icon, Image, Link, Skeleton, Stack, Table, Text, useBreakpointValue } from "@chakra-ui/react";
import { MdFilterList, MdHideImage, MdList, MdSearch, MdSearchOff } from "react-icons/md";
import { CardActions, EmptyState, ErrorState, LoadingState, SearchBar, TablePagination } from "@/components/common";
import { AppCombobox, HeaderActionOverlay } from "@/components/ui";
import { usePageHeader, PageActions, CreateAction } from "@/components/layout";
import { type Brand } from "@/features/partners/types";
import { usePartners } from "@/features/partners/context";
import { useImageURLs } from "@/features/images";
import { logoPlateBg } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";
import { useBrandActions } from "./useBrandActions";

const PAGE_SIZE = 12;

export function BrandLogo({ brand, url, isResolving, size = "sm" }: {
    brand: Brand;
    url: string | undefined;
    isResolving: boolean;
    size?: "sm" | "lg";
}) {
    const box = size === "lg"
        ? { w: { base: "72px", md: "136px" }, h: { base: "48px", md: "88px" }, p: { base: 1, md: 3 } }
        : { w: { base: "48px", md: "64px" }, h: { base: "32px", md: "40px" }, p: 1 };
    return (
        // A placa da própria marca: a arte é tinta fixa, e um logotipo claro some na placa clara.
        <Flex
            data-testid="brand-logo-plate"
            {...box}
            align="center"
            justify="center"
            flexShrink={0}
            bg={logoPlateBg(brand.logo_plate)}
            border="1px solid"
            borderColor="border"
            borderRadius="control"
        >
            {isResolving ? (
                <Skeleton w="full" h="full" borderRadius="control" />
            ) : url ? (
                // alt vazio: cada linha nomeia a marca ao lado do logo, e o leitor ouviria duas vezes.
                <Image src={url} alt="" maxH="full" maxW="full" objectFit="contain" />
            ) : (
                <Icon color="outlineVariant" boxSize="20px"><MdHideImage /></Icon>
            )}
        </Flex>
    );
}

export function BrsChips({ brand, compact = false }: { brand: Brand; compact?: boolean }) {
    const { t } = useLanguage();
    const chip = (label: string, bg: string, color: string) => (
        <Box as="span" px={2} py={1} borderRadius="full" flexShrink={0} textStyle="label" bg={bg} color={color}>{label}</Box>
    );
    // Linhas da lista levam um chip: a marca BRS padrão também vende BRS, então ele diz mais.
    if (compact) {
        if (brand.is_default_brs_brand) return chip(t('brands.defaultBrsBadge'), "warningContainer", "onWarningContainer");
        return brand.can_sell_brs ? chip(t('brands.brsBadge'), "primaryContainer", "onPrimaryContainer") : null;
    }
    return (
        <HStack gap={1} flexWrap="wrap">
            {brand.can_sell_brs && chip(t('brands.brsBadge'), "primaryContainer", "onPrimaryContainer")}
            {brand.is_default_brs_brand && chip(t('brands.defaultBrsBadge'), "warningContainer", "onWarningContainer")}
        </HStack>
    );
}

export function BrandsList() {
    usePageHeader('pageTitles.brands');
    return <BrandsListContent />;
}

/** A lista sem título de página: a aba de uma página de parceiro passa `partnerId`, que fixa o
    filtro de parceiro e deixa o título para aquela página. */
export function BrandsListContent({ partnerId }: { partnerId?: string }) {
    const { t } = useLanguage();
    const navigate = useNavigate();
    const { partners, allBrands, allCodes, isBrandsLoading: isLoading, error, refetch: refetchPartners, refetchBrands } = usePartners();
    const [searchParams, setSearchParams] = useSearchParams();
    const partnerFilter = partnerId ?? searchParams.get("partner") ?? "";
    const { openAdd, menuActions, dialogs } = useBrandActions({ defaultPartnerId: partnerFilter || undefined });
    const isTable = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false;
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);

    const setPartnerFilter = (id: string) => {
        setPage(1);
        setSearchParams(id ? { partner: id } : {});
    };

    const partnerChoices = useMemo(() => partners.map((p) => ({ value: p.id, label: p.name })), [partners]);
    const partnersById = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);
    // Contado da lista viva de códigos, como faz a de parceiros: gravar um código não envia evento `brands`.
    const codeCounts = useMemo(() => {
        const counts = new Map<string, number>();
        for (const c of allCodes) counts.set(c.brand_id, (counts.get(c.brand_id) ?? 0) + 1);
        return counts;
    }, [allCodes]);

    const term = search.toLowerCase();
    const filtered = allBrands
        .filter((b) => {
            if (partnerFilter && b.partner_id !== partnerFilter) return false;
            const partnerName = partnersById.get(b.partner_id)?.name ?? "";
            return b.name.toLowerCase().includes(term) || partnerName.toLowerCase().includes(term);
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    // A aba de um parceiro já restringe a lista, então só o resto conta como filtro escolhido por quem lê.
    const hasNoBrands = allBrands.every((b) => !!partnerId && b.partner_id !== partnerId);
    const isFiltered = !partnerId && !!partnerFilter;
    const clearSearch = () => {
        setSearch("");
        if (isFiltered) setPartnerFilter("");
        else setPage(1);
    };
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    // Uma exclusão ou sincronização pode esvaziar a última página sob quem lê.
    const currentPage = Math.min(page, totalPages);
    const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
    const { urls: logoUrls, isResolving } = useImageURLs(paginated.map((b) => b.logo_image_id));

    const codesText = (b: Brand) => {
        const n = codeCounts.get(b.id) ?? 0;
        return n === 1 ? t('brands.codesCountOne') : t('brands.codesCount', { count: n });
    };
    const open = (b: Brand) => navigate(`/brands/${b.id}`);
    const nameLink = (b: Brand) => (
        // inline: o Link flex do Chakra anularia o corte em duas linhas da linha no celular.
        <Link asChild display="inline" color="text" fontWeight="medium" _hover={{ color: "primary" }}>
            <RouterLink to={`/brands/${b.id}`} onClick={(e) => e.stopPropagation()}>{b.name}</RouterLink>
        </Link>
    );
    const menu = (b: Brand) => (
        // A linha abre a marca; o menu não pode.
        <Box onClick={(e) => e.stopPropagation()}>
            <CardActions actions={menuActions(b)} />
        </Box>
    );

    return (
        <>
            {isLoading ? (
                <LoadingState rows={4} columns={["64px", "1fr", "96px"]} />
            ) : error ? (
                // `error` só é falha de parceiros, então refazer só as marcas nunca o limpa.
                <ErrorState message={t('brands.loadError')} onRetry={() => { refetchPartners(); refetchBrands(); }} />
            ) : (
                <>
                    <PageActions>
                        <HeaderActionOverlay icon={<MdSearch />} label={t('brands.searchPlaceholder')} closeLabel={t('common.close')}>
                            <Box minW={{ md: "280px" }} w={{ base: "full", md: "auto" }}>
                                <SearchBar
                                    value={search}
                                    placeholder={t('brands.searchPlaceholder')}
                                    onChange={(val) => { setSearch(val); setPage(1); }}
                                />
                            </Box>
                        </HeaderActionOverlay>

                        {!partnerId && <HeaderActionOverlay icon={<MdFilterList />} label={t('brands.partnerFilterLabel')} closeLabel={t('common.close')}>
                            <AppCombobox
                                w={{ base: "full", md: "auto" }}
                                noMatchText={t('common.noMatch')}
                                // 180px cortava "Todos os parceiros" em "Todos os…".
                                minW={{ md: "200px" }}
                                label={t('brands.partnerFilterLabel')}
                                placeholder={t('brands.allPartnersOption')}
                                emptyOptionLabel={t('brands.allPartnersOption')}
                                value={partnerFilter}
                                onValueChange={setPartnerFilter}
                                options={partnerChoices}
                            />
                        </HeaderActionOverlay>}

                        <CreateAction label={t('partnersBrandsDialog.addButton')} onClick={openAdd} />
                    </PageActions>

                    {filtered.length === 0 ? (
                        hasNoBrands ? (
                            <EmptyState
                                icon={MdList}
                                title={t('brands.emptyTitle')}
                                description={t('brands.emptyDescription')}
                                action={{ label: t('partnersBrandsDialog.addButton'), onClick: openAdd }}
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
                                        <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted">{t('brands.columnBrand')}</Table.ColumnHeader>
                                        {!partnerId && <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted">{t('brands.columnPartner')}</Table.ColumnHeader>}
                                        <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted" textAlign="end">{t('brands.columnCodes')}</Table.ColumnHeader>
                                        <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted">{t('brands.columnBrs')}</Table.ColumnHeader>
                                        <Table.ColumnHeader w="56px"><Box srOnly>{t('common.moreActions')}</Box></Table.ColumnHeader>
                                    </Table.Row>
                                </Table.Header>
                                <Table.Body>
                                    {paginated.map((b) => {
                                        const partner = partnersById.get(b.partner_id);
                                        return (
                                            <Table.Row key={b.id} cursor="pointer" _hover={{ bg: "surfaceContainer.low" }} onClick={() => open(b)}>
                                                <Table.Cell px={4} py={2}>
                                                    <Flex align="center" gap={3}>
                                                        <BrandLogo brand={b} url={logoUrls[b.logo_image_id]} isResolving={isResolving(b.logo_image_id)} />
                                                        {nameLink(b)}
                                                    </Flex>
                                                </Table.Cell>
                                                {!partnerId && (
                                                    <Table.Cell px={4} py={2}>
                                                        {partner ? (
                                                            <Link asChild color="primary">
                                                                <RouterLink to={`/partners/${partner.id}`} onClick={(e) => e.stopPropagation()}>{partner.name}</RouterLink>
                                                            </Link>
                                                        ) : <Text color="outline">—</Text>}
                                                    </Table.Cell>
                                                )}
                                                {/* Número puro: o cabeçalho da coluna já o nomeia. */}
                                                <Table.Cell px={4} py={2} textAlign="end" fontVariantNumeric="tabular-nums">
                                                    {codeCounts.get(b.id) ?? 0}
                                                </Table.Cell>
                                                <Table.Cell px={4} py={2}><BrsChips brand={b} compact /></Table.Cell>
                                                <Table.Cell px={1} py={2}>{menu(b)}</Table.Cell>
                                            </Table.Row>
                                        );
                                    })}
                                </Table.Body>
                            </Table.Root>
                        </Box>
                    ) : (
                        <Stack as="ul" listStyleType="none" gap={0} bg="surface" border="1px solid" borderColor="border" borderRadius="surface" overflow="hidden">
                            {paginated.map((b) => {
                                const partner = partnersById.get(b.partner_id);
                                return (
                                    <Flex as="li" key={b.id} align="center" gap={3} ps={3} pe={1} py={2} cursor="pointer"
                                        _notFirst={{ borderTop: "1px solid", borderColor: "border" }}
                                        onClick={() => open(b)}>
                                        <Flex flex="1" minW={0} align="center" gap={3}>
                                            <BrandLogo brand={b} url={logoUrls[b.logo_image_id]} isResolving={isResolving(b.logo_image_id)} />
                                            <Stack gap={0} minW={0}>
                                                <Box lineClamp={2}>{nameLink(b)}</Box>
                                                <Text textStyle="bodySm" color="muted" truncate>
                                                    {!partnerId && partner && <>{partner.name} · </>}
                                                    <Text as="span">{codesText(b)}</Text>
                                                </Text>
                                            </Stack>
                                        </Flex>
                                        <BrsChips brand={b} compact />
                                        {menu(b)}
                                    </Flex>
                                );
                            })}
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
            {dialogs}
        </>
    );
}
