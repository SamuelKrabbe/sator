import { Box, Container, HStack, Text } from '@chakra-ui/react';

export function Footer() {
    return (
        <Box
            as="footer"
            bg="gray.50"
            borderTop="1px"
            borderColor="gray.200"
            py={6}
            pb="calc(1.5rem + env(safe-area-inset-bottom))"
            mt="auto"
        >
            <Container
                maxW={{ base: "container.sm", md: "container.md", xl: "100%" }}
                px={{ base: 4, md: 6, xl: 8 }}
            >
                <HStack gap={3} align="center" textAlign="center" justifyContent="center">
                    <Text fontSize="sm" color="gray.600">
                        © 2026 Calculadora SPV
                    </Text>

                </HStack>
            </Container>
        </Box>
    );
}
