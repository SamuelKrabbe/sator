import { Box, Container, HStack, Separator } from '@chakra-ui/react';
import { usePartners } from '@/features/partners';

export function Footer() {
    const { partners } = usePartners();

    const bassoURL = partners.find((p) =>
        p.name.toLowerCase().includes("basso")
    )?.website_url;
    const mhmURL = partners.find((p) =>
        p.name.toLowerCase().includes("mhm")
    )?.website_url;

    return (
        <Box
            as="footer"
            bg="white"
            borderTop="1px solid"
            borderColor="gray.200"
            mt="auto"
            // Add 60px (MobileNav height) + 16px buffer to mobile bottom padding
            pb={{ base: "76px", lg: 7 }} 
            pt={{ base: 5, md: 7 }}
        >
            <Container
                maxW={{ base: "full", md: "container.md", xl: "container.xl" }}
                px={{ base: 4, md: 8 }}
                py={{ base: 5, md: 7 }}
            >
                <HStack justify="center" align="center" gap={{ base: 6, md: 10 }}>
                    <a
                      href={mhmURL}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <picture>
                          <source media="(min-width: 80em)" srcSet="/logos/mhm/mhm_72.svg" />
                          <source media="(min-width: 62em)" srcSet="/logos/mhm/mhm_60.svg" />
                          <source media="(min-width: 48em)" srcSet="/logos/mhm/mhm_50.svg" />
                          <source media="(min-width: 30em)" srcSet="/logos/mhm/mhm_40.svg" />
                          <img
                              src="/logos/mhm/mhm_32.svg"
                              alt="MHM Logo"
                              loading="lazy"
                              style={{ width: "auto", objectFit: "contain", opacity: 0.8 }}
                          />
                      </picture>
                    </a>
                    <Separator
                        orientation="vertical"
                        h={{ base: "24px", sm: "32px", md: "40px", lg: "48px", xl: "58px" }}
                        borderColor="gray.200"
                    />
                    <a
                      href={bassoURL}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                        <picture>
                            <source media="(min-width: 80em)" srcSet="/logos/basso/basso_72.svg" />
                            <source media="(min-width: 62em)" srcSet="/logos/basso/basso_60.svg" />
                            <source media="(min-width: 48em)" srcSet="/logos/basso/basso_50.svg" />
                            <source media="(min-width: 30em)" srcSet="/logos/basso/basso_40.svg" />
                            <img
                                src="/logos/basso/basso_32.svg"
                                alt="Basso Pancotte Logo"
                                loading="lazy"
                                style={{ width: "auto", objectFit: "contain", opacity: 0.8 }}
                            />
                        </picture>
                    </a>
                </HStack>
            </Container>
        </Box>
    );
}
