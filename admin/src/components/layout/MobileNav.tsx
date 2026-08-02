import { Flex, Icon, Text } from '@chakra-ui/react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { NAV_ITEMS } from '@/constants/navigation';
import { MOBILE_NAV_HEIGHT } from '@/constants/layout';
import { useLanguage } from '@/i18n';

const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) => item.path !== '/profile');

export function MobileNav() {
    const location = useLocation();
    const { t } = useLanguage();

    return (
        <Flex
            as="nav"
            aria-label={t('nav.ariaLabel')}
            display={{ base: 'flex', lg: 'none' }}
            position="fixed"
            bottom="0"
            left="0"
            right="0"
            height={MOBILE_NAV_HEIGHT}
            // Fixed elements ignore ancestor padding, so the bar carries the
            // bottom inset itself; content-box so the inset adds to the 60px
            // instead of eating into it under the global border-box rule.
            pb="env(safe-area-inset-bottom)"
            boxSizing="content-box"
            bg="surface"
            borderTop="1px solid"
            borderColor="border"
            justifyContent="space-around"
            alignItems="stretch"
            zIndex="sticky"
            boxShadow={{ _light: "0 -2px 10px rgba(0,0,0,0.03)", _dark: "0 -2px 10px rgba(0,0,0,0.3)" }}
        >
            {MOBILE_NAV_ITEMS.map((item) => {
                const isActive = location.pathname === item.path;

                return (
                    <Flex
                        key={item.path}
                        asChild
                        flex="1"
                        direction="column"
                        align="center"
                        justify="center"
                        gap={1}
                        color={isActive ? 'primary' : 'muted'}
                        textDecoration="none"
                    >
                        <RouterLink to={item.path} aria-current={isActive ? 'page' : undefined}>
                            <Icon as={item.icon} boxSize="22px" />
                            <Text fontSize="2xs" fontWeight={isActive ? 'semibold' : 'normal'} lineHeight="1">
                                {t(item.labelKey)}
                            </Text>
                        </RouterLink>
                    </Flex>
                );
            })}
        </Flex>
    );
}
