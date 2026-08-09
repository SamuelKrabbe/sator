import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Box, Flex, Text, Stack } from "@chakra-ui/react";
import { MdChevronRight, MdList, MdFilterList, MdSearch } from "react-icons/md";
import { usePartners } from "@/features/partners";
import { useLanguage } from "@/i18n";
import { useEvents } from "@/features/events";
import { ErrorState, LoadingSpinner, SearchBar } from "@/components/common";
import { AppSelect, HeaderActionOverlay } from "@/components/ui";
import { usePageHeader, PageActions } from "@/components/layout";
import { StandardsSection, getAllStandards, type StandardWithBrand } from "@/features/standards";

export function StandardsPage() {
    usePageHeader('pageTitles.standards');
    const { t } = useLanguage();
    const { partners, allBrands } = usePartners();
    const { lastEvent } = useEvents();
    const [searchParams, setSearchParams] = useSearchParams();

    const brandFilter = searchParams.get("brand") ?? "";

    const setBrandFilter = (id: string) => {
        setSearchParams(id ? { brand: id } : {});
    };

    const partnersById = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

    const [search, setSearch] = useState("");
    const [allStandards, setAllStandards] = useState<StandardWithBrand[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadAll = useCallback(async () => {
        try {
            const fresh = await getAllStandards();
            setAllStandards(fresh);
            setError(null);
        } catch {
            setError(t('standardsPage.loadAllError'));
        } finally {
            setIsLoading(false);
        }
    }, [t]);

    // Only the unfiltered, cross-brand list needs its own data: once a brand
    // is picked, StandardsSection owns loading and re-syncing that brand's data.
    useEffect(() => {
        if (brandFilter) return;
        setIsLoading(true);
        void loadAll();
    }, [brandFilter, loadAll]);

    useEffect(() => {
        if (!lastEvent || brandFilter) return;
        if (lastEvent.entity === "brand_standards") void loadAll();
    }, [lastEvent, brandFilter, loadAll]);

    const visibleStandards = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return allStandards;
        return allStandards.filter(
            (s) => s.name.toLowerCase().includes(term) || s.brand_name.toLowerCase().includes(term),
        );
    }, [allStandards, search]);

    return (
        <Box flex="1" minH="100vh" bg="bg">
            <Box px={{ base: 4, md: 8 }} py={{ base: 5, md: 8 }}>
                <PageActions>
                    {/* Only the cross-brand list is searchable here — once a
                        brand is picked StandardsSection owns its own list. */}
                    {!brandFilter && (
                        <HeaderActionOverlay icon={<MdSearch />} label={t('standardsPage.searchPlaceholder')} closeLabel={t('common.close')}>
                            <Box minW={{ md: "200px" }} w={{ base: "full", md: "auto" }}>
                                <SearchBar
                                    value={search}
                                    placeholder={t('standardsPage.searchPlaceholder')}
                                    onChange={setSearch}
                                />
                            </Box>
                        </HeaderActionOverlay>
                    )}
                    <HeaderActionOverlay icon={<MdFilterList />} label={t('standardsPage.brandFilterLabel')} closeLabel={t('common.close')}>
                        <AppSelect
                            w={{ base: "full", md: "auto" }}
                            minW={{ md: "180px" }}
                            label={t('standardsPage.brandFilterLabel')}
                            placeholder={t('standardsPage.allBrandsOption')}
                            emptyOptionLabel={t('standardsPage.allBrandsOption')}
                            value={brandFilter}
                            onValueChange={setBrandFilter}
                            options={allBrands.map((brand) => {
                                const partner = partnersById.get(brand.partner_id);
                                return {
                                    value: brand.id,
                                    label: partner ? `${brand.name} — ${partner.name}` : brand.name,
                                };
                            })}
                        />
                    </HeaderActionOverlay>
                </PageActions>

                {brandFilter ? (
                    <Box bg="surface" border="1px solid" borderColor="border" borderRadius="2xl" p={{ base: 4, md: 6 }}>
                        <StandardsSection brandId={brandFilter} />
                    </Box>
                ) : isLoading ? (
                    <LoadingSpinner />
                ) : error ? (
                    <ErrorState message={error} onRetry={loadAll} />
                ) : visibleStandards.length === 0 ? (
                    <Flex direction="column" align="center" justify="center" py={20} gap={3}>
                        <Box color={{ _light: "pasture.300", _dark: "pasture.700" }} fontSize="40px"><MdList /></Box>
                        <Text color="muted" fontSize="sm">{search ? t('standardsPage.emptySearch') : t('standardsPage.emptyAll')}</Text>
                    </Flex>
                ) : (
                    <Stack gap={2}>
                        {visibleStandards.map((standard) => (
                            <Flex
                                key={standard.id}
                                role="button"
                                tabIndex={0}
                                align="center"
                                gap={3}
                                bg="surface"
                                border="1px solid"
                                borderColor="border"
                                borderRadius="xl"
                                px={4}
                                py={3}
                                cursor="pointer"
                                transition="border-color 0.15s, box-shadow 0.15s"
                                _hover={{ borderColor: { _light: "pasture.300", _dark: "pasture.700" }, shadow: "sm" }}
                                onClick={() => setBrandFilter(standard.partner_brand_id)}
                            >
                                <Box flex="1" minW={0}>
                                    <Text fontSize="sm" fontWeight="600" color="text" truncate>
                                        {standard.name}
                                    </Text>
                                    <Text fontSize="xs" color="muted" truncate>
                                        {standard.brand_name}
                                    </Text>
                                </Box>
                                <Box color="muted" flexShrink={0}>
                                    <MdChevronRight size={18} />
                                </Box>
                            </Flex>
                        ))}
                    </Stack>
                )}
            </Box>
        </Box>
    );
}
