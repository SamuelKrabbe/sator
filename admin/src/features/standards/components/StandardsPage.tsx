import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Box, Flex, Text, Heading, NativeSelect } from "@chakra-ui/react";
import { MdOutlineListAlt } from "react-icons/md";
import { usePartners } from "@/features/partners";
import { useLanguage } from "@/i18n";
import { StandardsSection } from "@/features/standards";

export function StandardsPage() {
    const { t } = useLanguage();
    const { partners, allBrands } = usePartners();
    const [searchParams, setSearchParams] = useSearchParams();

    const brandFilter = searchParams.get("brand") ?? "";

    const setBrandFilter = (id: string) => {
        setSearchParams(id ? { brand: id } : {});
    };

    const partnersById = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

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
                            <option value="">{t('standardsPage.selectBrandOption')}</option>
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
                ) : (
                    <Flex direction="column" align="center" justify="center" py={20} gap={3}>
                        <Box color={{ _light: "pasture.300", _dark: "pasture.700" }} fontSize="40px"><MdOutlineListAlt /></Box>
                        <Text color="muted" fontSize="sm">{t('standardsPage.selectBrandPrompt')}</Text>
                    </Flex>
                )}
            </Box>
        </Box>
    );
}
