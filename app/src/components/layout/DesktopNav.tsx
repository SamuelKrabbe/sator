import { Box, Container, Flex, Icon, Text } from "@chakra-ui/react";
import { Link as RouterLink, useLocation } from "react-router-dom";
import { NAV_ITEMS } from "@/constants/navigation";
import { useLanguage } from "@/i18n";
import { HEADER_TOTAL_HEIGHT_MD } from "@/constants/layout";

export function DesktopNav() {
    const location = useLocation();
    const { t } = useLanguage();
    return (
        <Box
            display={{ base: "none", lg: "block" }}
            position="sticky"
            top={HEADER_TOTAL_HEIGHT_MD}
            zIndex="sticky"
            bg="surface"
            borderBottom="1px solid"
            borderColor="border"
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
                                    bg={isActive ? { _light: 'pasture.50', _dark: 'pasture.900' } : 'transparent'}
                                    border="1px solid"
                                    borderColor={isActive ? { _light: 'pasture.100', _dark: 'pasture.700' } : 'transparent'}
                                >
                                    <Icon as={item.icon} boxSize="18px" />
                                    <Text fontSize="sm">{t(item.labelKey)}</Text>
                                </Flex>
                            </RouterLink>
                        );
                    })}
                </Flex>
            </Container>
        </Box>
    );
}
