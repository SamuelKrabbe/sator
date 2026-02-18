import { Box, Container, HStack, Separator } from '@chakra-ui/react';

export function Footer() {
    return (
        <Box
            as="footer"
            bg="white"
            borderTop="1px solid"
            borderColor="gray.100"
            mt="auto"
        >
            <Container
                maxW={{ base: "full", md: "container.md", xl: "container.xl" }}
                px={{ base: 4, md: 8 }}
                py={{ base: 5, md: 7 }}
            >
                <HStack justify="center" align="center" gap={{ base: 6, md: 10 }}>
                    <picture>
                        <source media="(min-width: 80em)" srcSet="./public/logos/mhm/app_205x72.png" />
                        <source media="(min-width: 62em)" srcSet="./public/logos/mhm/app_171x60.png" />
                        <source media="(min-width: 48em)" srcSet="./public/logos/mhm/app_143x50.png" />
                        <source media="(min-width: 30em)" srcSet="./public/logos/mhm/app_114x40.png" />
                        <img
                            src="./public/logos/mhm/app_91x32.png"
                            alt="MHM Logo"
                            style={{ width: "auto", objectFit: "contain", opacity: 0.8 }}
                        />
                    </picture>

                    <Separator
                        orientation="vertical"
                        h={{ base: "24px", sm: "32px", md: "40px", lg: "48px", xl: "58px" }}
                        borderColor="gray.200"
                    />

                    <picture>
                        <source media="(min-width: 80em)" srcSet="./public/logos/basso/app_173x72.png" />
                        <source media="(min-width: 62em)" srcSet="./public/logos/basso/app_144x60.png" />
                        <source media="(min-width: 48em)" srcSet="./public/logos/basso/app_120x50.png" />
                        <source media="(min-width: 30em)" srcSet="./public/logos/basso/app_96x40.png" />
                        <img
                            src="./public/logos/basso/app_77x32.png"
                            alt="Basso Pancote Logo"
                            style={{ width: "auto", objectFit: "contain", opacity: 0.8 }}
                        />
                    </picture>
                </HStack>
            </Container>
        </Box>
    );
}
