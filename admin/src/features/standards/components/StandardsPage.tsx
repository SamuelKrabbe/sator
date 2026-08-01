import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Box, Flex, Text, Heading, NativeSelect, Stack } from "@chakra-ui/react";
import { MdOutlineListAlt } from "react-icons/md";
import { LuChevronRight } from "react-icons/lu";
import { usePartners } from "@/features/partners";
import { useLanguage } from "@/i18n";
import { useEvents } from "@/features/events";
import { ErrorState, LoadingSpinner } from "@/components/common";
import { StandardsSection, getAllStandards, type StandardWithBrand } from "@/features/standards";

export function StandardsPage() {
    const { t } = useLanguage();
    const { partners, allBrands } = usePartners();
    const { lastEvent } = useEvents();
    const [searchParams, setSearchParams] = useSearchParams();

    const brandFilter = searchParams.get("brand") ?? "";

    const setBrandFilter = (id: string) => {
        setSearchParams(id ? { brand: id } : {});
    };

    const partnersById = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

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

    return (
        <Box flex="1" minH="100vh" bg="bg">
            <Box px={{ base: 4, md: 8 }} py={{ base: 5, md: 8 }}>
                <Flex
                  direction={{ base: "column", md: "row" }}
                  justify="space-between"
                  align={{ base: "flex-start", md: "center" }}
                  gap={3}
                  mb={{ base: 5, md: 8 }}
                >
                  <Heading fontSize={{ base: "xl", md: "2xl" }} fontWeight="700" color="text">
                    {t('standardsPage.pageTitle')}
                  </Heading>
                </Flex>

                <Flex align="center" gap={2} mb={6} wrap="wrap">
                    <NativeSelect.Root w="auto" minW="220px">
                        <NativeSelect.Field
                            value={brandFilter}
                            onChange={(e) => setBrandFilter(e.target.value)}
                            aria-label={t('standardsPage.brandFilterLabel')}
                        >
                            <option value="">{t('standardsPage.allBrandsOption')}</option>
                            {allBrands.map((brand) => {
                                const partner = partnersById.get(brand.partner_id);
                                return (
                                    <option key={brand.id} value={brand.id}>
                                        {partner ? `${brand.name} — ${partner.name}` : brand.name}
                                    </option>
                                );
                            })}
                        </NativeSelect.Field>
                        <NativeSelect.Indicator />
                    </NativeSelect.Root>
                </Flex>

                {brandFilter ? (
                    <Box bg="surface" border="1px solid" borderColor="border" borderRadius="2xl" p={{ base: 4, md: 6 }}>
                        <StandardsSection brandId={brandFilter} />
                    </Box>
                ) : isLoading ? (
                    <LoadingSpinner />
                ) : error ? (
                    <ErrorState message={error} onRetry={loadAll} />
                ) : allStandards.length === 0 ? (
                    <Flex direction="column" align="center" justify="center" py={20} gap={3}>
                        <Box color={{ _light: "pasture.300", _dark: "pasture.700" }} fontSize="40px"><MdOutlineListAlt /></Box>
                        <Text color="muted" fontSize="sm">{t('standardsPage.emptyAll')}</Text>
                    </Flex>
                ) : (
                    <Stack gap={2}>
                        {allStandards.map((standard) => (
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
                                    <LuChevronRight size={18} />
                                </Box>
                            </Flex>
                        ))}
                    </Stack>
                )}
            </Box>
        </Box>
    );
}
