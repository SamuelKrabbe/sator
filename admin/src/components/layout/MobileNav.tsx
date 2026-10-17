import { Box, Flex, Icon, Text } from '@chakra-ui/react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { NAV_ITEMS, matchNavItem, navAriaCurrent } from '@/constants/navigation';
import { MOBILE_NAV_HEIGHT } from '@/constants/layout';
import { useLanguage } from '@/i18n';
import { NavigationIndicator } from './NavigationIndicator';

const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) => item.inMobileBar !== false);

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
            // Fixed elements ignore ancestor padding, so the bar carries the inset itself;
            // content-box keeps it adding to the height rather than eating into it.
            pb="env(safe-area-inset-bottom)"
            boxSizing="content-box"
            bg="surfaceContainer"
            borderTop="1px solid"
            borderColor="border"
            justifyContent="space-around"
            alignItems="center"
            zIndex="sticky"
        >
            {MOBILE_NAV_ITEMS.map((item) => {
                const match = matchNavItem(location.pathname, item);
                const isActive = match !== null;

                return (
                    <Flex
                        key={item.path}
                        asChild
                        flex="1"
                        minW={0}
                        direction="column"
                        align="center"
                        justify="center"
                        gap={1}
                        height="100%"
                        textDecoration="none"
                        color={isActive ? 'onSecondaryContainer' : 'muted'}
                    >
                        <RouterLink to={item.path} aria-current={navAriaCurrent(match)}>
                            <Box position="relative" width="64px" maxW="100%" height="32px" display="flex" alignItems="center" justifyContent="center">
                                {isActive && <NavigationIndicator radius="indicator" />}
                                <Icon as={isActive ? item.iconActive : item.icon} boxSize="24px" position="relative" />
                            </Box>
                            <Text textStyle="label" fontWeight={isActive ? 'label' : 'normal'} maxW="100%" truncate>
                                {t(item.labelKey)}
                            </Text>
                        </RouterLink>
                    </Flex>
                );
            })}
        </Flex>
    );
}
