import { Box, Flex, HStack, Text, Separator } from '@chakra-ui/react';
import { usePartners } from '@/features/partners';

export function PartnerBanner() {
    const { partners } = usePartners();

    const bassoURL = partners.find((p) =>
        p.name.toLowerCase().includes("basso")
    )?.website_url;
    const mhmURL = partners.find((p) =>
        p.name.toLowerCase().includes("mhm")
    )?.website_url;

    return (
        <Box
            bg="white"
            border="1px solid"
            borderColor="gray.200"
            borderRadius="md"
            px={{ base: 3, md: 4 }}
            py={{ base: 2, md: 2.5 }}
            mb={4}
            boxShadow="2xs"
        >
            <Flex
                direction={{ base: "column", sm: "row" }}
                justify="space-between"
                align="center"
                gap={{ base: 2, sm: 4 }}
            >
                <Text 
                    fontSize="xs" 
                    color="gray.500" 
                    fontWeight="medium"
                    textAlign={{ base: "center", sm: "left" }}
                >
                    Desenvolvido em parceria com:
                </Text>

                <HStack justify="center" align="center" gap={{ base: 4, md: 6 }}>
                    <a
                        href={mhmURL}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'flex', alignItems: 'center' }}
                    >
                        <picture>
                            <source media="(min-width: 62em)" srcSet="/logos/mhm/mhm_50.svg" />
                            <source media="(min-width: 48em)" srcSet="/logos/mhm/mhm_40.svg" />
                            <img
                                src="/logos/mhm/mhm_32.svg"
                                alt="MHM Logo"
                                loading="lazy"
                                style={{ 
                                    height: "22px", 
                                    width: "auto", 
                                    objectFit: "contain", 
                                    opacity: 0.85 
                                }}
                            />
                        </picture>
                    </a>

                    <Separator
                        orientation="vertical"
                        h={{ base: "16px", md: "20px" }}
                        borderColor="gray.200"
                    />

                    <a
                        href={bassoURL}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'flex', alignItems: 'center' }}
                    >
                        <picture>
                            <source media="(min-width: 62em)" srcSet="/logos/basso/basso_50.svg" />
                            <source media="(min-width: 48em)" srcSet="/logos/basso/basso_40.svg" />
                            <img
                                src="/logos/basso/basso_32.svg"
                                alt="Basso Pancotte Logo"
                                loading="lazy"
                                style={{ 
                                    height: "22px", 
                                    width: "auto", 
                                    objectFit: "contain", 
                                    opacity: 0.85 
                                }}
                            />
                        </picture>
                    </a>
                </HStack>
            </Flex>
        </Box>
    );
}
