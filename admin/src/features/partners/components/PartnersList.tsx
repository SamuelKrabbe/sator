import { useMemo, useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { Box, Flex, HStack, Icon, Image, Link, Skeleton, Stack, Table, Text, useBreakpointValue } from "@chakra-ui/react";
import { MdHideImage, MdList, MdSearch, MdSearchOff } from "react-icons/md";
import { CardActions, EmptyState, ErrorState, LoadingState, SearchBar, TablePagination } from "@/components/common";
import { HeaderActionOverlay } from "@/components/ui";
import { usePageHeader, PageActions, CreateAction } from "@/components/layout";
import { type PartnerResponse } from "@/features/partners/types";
import { usePartners } from "@/features/partners/context";
import { useImageURLs } from "@/features/images";
import { logoPlateBg } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";
import { usePartnerActions } from "./usePartnerActions";
import { siteLabel } from "./format";

const PAGE_SIZE = 12;

/** Três estados, não dois: uma URL não resolvida segurava um placeholder que depois trocava pelo
    logo real, e essa troca era o flicker. */
export function PartnerLogo({ partner, url, isResolving, size = "sm" }: {
    partner: PartnerResponse;
    url: string | undefined;
    isResolving: boolean;
    size?: "sm" | "lg";
}) {
    const box = size === "lg"
        ? { w: { base: "72px", md: "136px" }, h: { base: "48px", md: "88px" }, p: { base: 1, md: 3 } }
        : { w: { base: "48px", md: "64px" }, h: { base: "32px", md: "40px" }, p: 1 };
    return (
        // A placa do próprio parceiro: a arte é tinta fixa, e um logotipo claro some na placa clara.
        <Flex
            {...box}
            align="center"
            justify="center"
            flexShrink={0}
            bg={logoPlateBg(partner.logo_plate)}
            border="1px solid"
            borderColor="border"
            borderRadius="control"
        >
            {isResolving ? (
                <Skeleton w="full" h="full" borderRadius="control" />
            ) : url ? (
                // alt vazio: cada linha nomeia o parceiro ao lado do logo, e o leitor ouviria duas vezes.
                <Image src={url} alt="" maxH="full" maxW="full" objectFit="contain" />
            ) : (
                <Icon color="outlineVariant" boxSize="20px"><MdHideImage /></Icon>
            )}
        </Flex>
    );
}

export function StatusChip({ partnerId, active }: { partnerId: string; active: boolean }) {
    const { t } = useLanguage();
    return (
        <Box
            data-testid={`partner-status-${partnerId}`}
            as="span"
            px={2}
            py={1}
            borderRadius="full"
            flexShrink={0}
            textStyle="label"
            bg={active ? "secondaryContainer" : "warningContainer"}
            color={active ? "onSecondaryContainer" : "onWarningContainer"}
        >
            {active ? t('partners.activeStatus') : t('partners.inactiveStatus')}
        </Box>
    );
}

export function PartnersList() {
    usePageHeader('pageTitles.partners');
    const { t } = useLanguage();
    const navigate = useNavigate();
    const { partners, allBrands, allCodes, isLoading, error, refetch } = usePartners();
    const { isActive, openAdd, menuActions, dialogs } = usePartnerActions();
    const isTable = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false;
    // Ao lado da sidebar, abaixo de xl a coluna de site espremia os nomes em cinco linhas.
    const showSite = useBreakpointValue({ base: false, xl: true }, { ssr: false }) ?? false;
    // Contado das listas vivas: as contagens do payload de parceiro só atualizam com evento `partners`.
    const { brandCounts, codeCounts } = useMemo(() => {
        const brandCounts = new Map<string, number>();
        const codeCounts = new Map<string, number>();
        for (const b of allBrands) brandCounts.set(b.partner_id, (brandCounts.get(b.partner_id) ?? 0) + 1);
        for (const c of allCodes) codeCounts.set(c.partner_id, (codeCounts.get(c.partner_id) ?? 0) + 1);
        return { brandCounts, codeCounts };
    }, [allBrands, allCodes]);
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);

    // Inativos por último: são a exceção, e o staff vem aqui pelos que vendem.
    const filtered = partners
        .filter((p) =>
            p.name?.toLowerCase().includes(search.toLowerCase()) ||
            p.slug?.toLowerCase().includes(search.toLowerCase()))
        .sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.name.localeCompare(b.name));
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    // Uma exclusão ou sincronização pode esvaziar a última página sob quem lê.
    const currentPage = Math.min(page, totalPages);
    const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
    const { urls: logoUrls, isResolving } = useImageURLs(paginated.map((p) => p.logo_image_id));

    const count = (n: number, one: Parameters<typeof t>[0], many: Parameters<typeof t>[0]) => `${n} ${t(n === 1 ? one : many)}`;
    const brandsText = (p: PartnerResponse) => count(brandCounts.get(p.id) ?? 0, 'partners.brandSingular', 'partners.brandPlural');
    const codesText = (p: PartnerResponse) => count(codeCounts.get(p.id) ?? 0, 'partners.codeSingular', 'partners.codePlural');
    const open = (p: PartnerResponse) => navigate(`/partners/${p.id}`);
    const nameLink = (p: PartnerResponse) => (
        // inline: o Link flex do Chakra anularia o corte em duas linhas da linha no celular.
        <Link asChild display="inline" color="text" fontWeight="medium" _hover={{ color: "primary" }}>
            <RouterLink to={`/partners/${p.id}`} onClick={(e) => e.stopPropagation()}>{p.name}</RouterLink>
        </Link>
    );
    const menu = (p: PartnerResponse) => (
        // A linha abre o parceiro; o menu não pode.
        <Box onClick={(e) => e.stopPropagation()}>
            <CardActions actions={menuActions(p)} />
        </Box>
    );

    return (
        <>
            {isLoading ? (
                <LoadingState rows={4} columns={["64px", "1fr", "96px"]} />
            ) : error ? (
                <ErrorState message={t('partners.loadError')} onRetry={refetch} />
            ) : (
                <>
                    <PageActions>
                        <HeaderActionOverlay icon={<MdSearch />} label={t('partners.searchPlaceholder')} closeLabel={t('common.close')}>
                            <Box minW={{ md: "280px" }} w={{ base: "full", md: "auto" }}>
                                <SearchBar
                                    value={search}
                                    placeholder={t('partners.searchPlaceholder')}
                                    onChange={(val) => { setSearch(val); setPage(1); }}
                                />
                            </Box>
                        </HeaderActionOverlay>
                        <CreateAction label={t('partners.addButton')} onClick={openAdd} />
                    </PageActions>

                    {filtered.length === 0 ? (
                        partners.length === 0 ? (
                            <EmptyState
                                icon={MdList}
                                title={t('partners.emptyTitle')}
                                description={t('partners.emptyDescription')}
                                action={{ label: t('partners.addButton'), onClick: openAdd }}
                            />
                        ) : (
                            <EmptyState
                                icon={MdSearchOff}
                                title={t('searchBar.noResults')}
                                description={t('searchBar.noResultsHint')}
                                action={{ label: t('searchBar.clear'), onClick: () => { setSearch(""); setPage(1); } }}
                            />
                        )
                    ) : isTable ? (
                        <Box bg="surface" border="1px solid" borderColor="border" borderRadius="surface" overflowX="auto">
                            <Table.Root>
                                <Table.Header>
                                    <Table.Row bg="surfaceContainer.low">
                                        <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted">{t('partners.columnPartner')}</Table.ColumnHeader>
                                        {showSite && <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted">{t('partners.columnSite')}</Table.ColumnHeader>}
                                        <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted" textAlign="end">{t('partners.columnBrands')}</Table.ColumnHeader>
                                        <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted" textAlign="end">{t('partners.columnCodes')}</Table.ColumnHeader>
                                        <Table.ColumnHeader px={4} py={3} textStyle="label" color="muted">{t('partners.columnStatus')}</Table.ColumnHeader>
                                        <Table.ColumnHeader w="56px"><Box srOnly>{t('common.moreActions')}</Box></Table.ColumnHeader>
                                    </Table.Row>
                                </Table.Header>
                                <Table.Body>
                                    {paginated.map((p) => {
                                        const active = isActive(p);
                                        return (
                                            <Table.Row key={p.id} cursor="pointer" _hover={{ bg: "surfaceContainer.low" }} onClick={() => open(p)}>
                                                <Table.Cell px={4} py={2}>
                                                    <Flex data-testid={`partner-info-${p.id}`} align="center" gap={3} opacity={active ? 1 : 0.6}>
                                                        <PartnerLogo partner={p} url={logoUrls[p.logo_image_id]} isResolving={isResolving(p.logo_image_id)} />
                                                        {nameLink(p)}
                                                    </Flex>
                                                </Table.Cell>
                                                {showSite && <Table.Cell px={4} py={2} maxW="240px">
                                                    {p.website_url ? (
                                                        <Link href={p.website_url} target="_blank" rel="noopener noreferrer" color="primary"
                                                            display="block" truncate onClick={(e) => e.stopPropagation()}>
                                                            {siteLabel(p.website_url)}
                                                        </Link>
                                                    ) : <Text color="outline">—</Text>}
                                                </Table.Cell>}
                                                {/* Números puros: o cabeçalho da coluna já os nomeia. */}
                                                <Table.Cell px={4} py={2} textAlign="end" fontVariantNumeric="tabular-nums">
                                                    {brandCounts.get(p.id) ?? 0}
                                                </Table.Cell>
                                                <Table.Cell px={4} py={2} textAlign="end" fontVariantNumeric="tabular-nums">
                                                    {codeCounts.get(p.id) ?? 0}
                                                </Table.Cell>
                                                <Table.Cell px={4} py={2}><StatusChip partnerId={p.id} active={active} /></Table.Cell>
                                                <Table.Cell px={1} py={2}>{menu(p)}</Table.Cell>
                                            </Table.Row>
                                        );
                                    })}
                                </Table.Body>
                            </Table.Root>
                        </Box>
                    ) : (
                        <Stack as="ul" listStyleType="none" gap={0} bg="surface" border="1px solid" borderColor="border" borderRadius="surface" overflow="hidden">
                            {paginated.map((p) => {
                                const active = isActive(p);
                                return (
                                    // Quebra em tamanhos de texto grandes: o chip e o menu espremiam o nome até sumir.
                                    <Flex as="li" key={p.id} align="center" gap={3} wrap="wrap" ps={3} pe={1} py={2} cursor="pointer"
                                        _notFirst={{ borderTop: "1px solid", borderColor: "border" }}
                                        onClick={() => open(p)}>
                                        <Flex data-testid={`partner-info-${p.id}`} flex="1 1 10rem" minW={0} align="center" gap={3} opacity={active ? 1 : 0.6}>
                                            <PartnerLogo partner={p} url={logoUrls[p.logo_image_id]} isResolving={isResolving(p.logo_image_id)} />
                                            <Stack gap={0} minW={0}>
                                                <Box lineClamp={2}>{nameLink(p)}</Box>
                                                <Text textStyle="bodySm" color="muted" truncate>
                                                    <Text as="span">{brandsText(p)}</Text> · <Text as="span">{codesText(p)}</Text>
                                                </Text>
                                            </Stack>
                                        </Flex>
                                        <HStack gap={3} ms="auto">
                                            <StatusChip partnerId={p.id} active={active} />
                                            {menu(p)}
                                        </HStack>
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
