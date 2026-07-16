import { Box, Container, Flex, Icon, Text } from "@chakra-ui/react";
import { Link as RouterLink, useLocation } from "react-router-dom";
import { NAV_ITEMS } from "@/constants/navigation";

export function DesktopNav() {
    const location = useLocation();
    return (
        <Box
            display={{ base: "none", lg: "block" }}
            position="sticky"
            top="72px"
            zIndex="sticky"
            bg="white"
            borderBottom="1px solid"
            borderColor="gray.100"
            py={3}
        >
            <Container maxW="100%" px={8}>
                <Flex justify="center" gap={2}>
                    {NAV_ITEMS.map((item) => {
                        const isActive = location.pathname === item.path;
                        return (
                            <RouterLink key={item.path} to={item.path} style={{ textDecoration: 'none' }}>
                                <Flex
                                    align="center"
                                    gap={2}
                                    px={4}
                                    py={2}
                                    borderRadius="full"
                                    color={isActive ? 'primary' : 'muted'}
                                    bg={isActive ? 'pasture.50' : 'transparent'}
                                    border="1px solid"
                                    borderColor={isActive ? 'pasture.100' : 'transparent'}
                                >
                                    <Icon as={item.icon} boxSize="18px" />
                                    <Text fontSize="sm">{item.label}</Text>
                                </Flex>
                            </RouterLink>
                        );
                    })}
                </Flex>
            </Container>
        </Box>
    );
}
