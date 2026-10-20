import { Box, Flex, Icon, Text } from '@chakra-ui/react'
import { Link as RouterLink } from 'react-router-dom'
import { type NavItem } from '@/constants/navigation'
import { NAV_BAR_HEIGHT } from '@/constants/layout'
import { useLanguage } from '@/i18n'
import { NavigationIndicator } from './NavigationIndicator'

export interface NavigationVariantProps {
  items: NavItem[]
  activePath: string
}

export function NavigationBar({ items, activePath }: NavigationVariantProps) {
  const { t } = useLanguage()

  return (
    <Flex
      as="nav"
      aria-label={t('nav.ariaLabel')}
      position="fixed"
      bottom="0"
      left="0"
      right="0"
      height={NAV_BAR_HEIGHT}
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
      {items.map((item) => {
        const isActive = activePath === item.path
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
            <RouterLink to={item.path} aria-current={isActive ? 'page' : undefined}>
              <Box position="relative" width="64px" height="32px" display="flex" alignItems="center" justifyContent="center">
                {isActive && <NavigationIndicator radius="indicator" />}
                <Icon as={isActive ? item.iconActive : item.icon} boxSize="24px" position="relative" />
              </Box>
              {/* Truncated, not wrapped: the bar's height is fixed, and at 200% text the labels ran into each other. */}
              <Text textStyle="label" fontWeight={isActive ? 'label' : 'normal'} lineHeight="1" maxW="full" px={1} truncate>
                {t(item.labelKey)}
              </Text>
            </RouterLink>
          </Flex>
        )
      })}
    </Flex>
  )
}
