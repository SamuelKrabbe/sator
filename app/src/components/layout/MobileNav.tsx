import { Flex, Box, Icon } from '@chakra-ui/react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { NAV_ITEMS } from '@/constants/navigation';

const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) => item.path !== '/profile');

export function MobileNav() {
    const location = useLocation();
    return (
        <Flex
            display={{ base: 'flex', lg: 'none' }}
            position="fixed"
            bottom="0"
            left="0"
            right="0"
            height="60px"
            bg="surface"
            borderTop="1px solid"
            borderColor="border"
            justifyContent="space-around"
            alignItems="center"
            zIndex="10"
            boxShadow={{ _light: "0 -2px 10px rgba(0,0,0,0.03)", _dark: "0 -2px 10px rgba(0,0,0,0.3)" }}
        >
            {MOBILE_NAV_ITEMS.map((item) => {
                const isActive = location.pathname === item.path;
                return (
                    <Box key={item.path} flex="1" height="100%">
                        <RouterLink
                            to={item.path}
                            style={{ display: 'flex', height: '100%', width: '100%', justifyContent: 'center', alignItems: 'center', textDecoration: 'none' }}
                        >
                            <Icon
                                as={item.icon}
                                boxSize="24px"
                                color={isActive ? 'pasture.500' : 'muted'}
                                transition="all 0.2s"
                                transform={isActive ? 'scale(1.15)' : 'scale(1)'}
                            />
                        </RouterLink>
                    </Box>
                );
            })}
        </Flex>
    );
}
