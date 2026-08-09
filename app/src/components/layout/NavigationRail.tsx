import { Box, Flex, Icon, Text } from '@chakra-ui/react'
import { Link as RouterLink } from 'react-router-dom'
import { useLanguage } from '@/i18n'
import { NAV_RAIL_WIDTH, HEADER_TOTAL_HEIGHT_MD } from '@/constants/layout'
import { NavigationIndicator } from './NavigationIndicator'
import { type NavigationVariantProps } from './NavigationBar'

export function NavigationRail({ items, activePath }: NavigationVariantProps) {
  const { t } = useLanguage()

  return (
    <Flex
      as="nav"
      aria-label={t('nav.ariaLabel')}
      direction="column"
      align="center"
      gap={3}
      pt={4}
      flexShrink={0}
      width={NAV_RAIL_WIDTH}
      position="sticky"
      top={HEADER_TOTAL_HEIGHT_MD}
      height={`calc(100dvh - ${HEADER_TOTAL_HEIGHT_MD})`}
      // Four items never overflow, but a fifth is one commit away and the
      // scroll container costs nothing.
      overflowY="auto"
      bg="surfaceContainer"
      borderInlineEnd="1px solid"
      borderColor="border"
    >
      {items.map((item) => {
        const isActive = activePath === item.path
        return (
          <Flex
            key={item.path}
            asChild
            direction="column"
            align="center"
            gap={1}
            width="100%"
            textDecoration="none"
            color={isActive ? 'onSecondaryContainer' : 'muted'}
          >
            <RouterLink to={item.path} aria-current={isActive ? 'page' : undefined}>
              <Box position="relative" width="56px" height="32px" display="flex" alignItems="center" justifyContent="center">
                {isActive && <NavigationIndicator borderRadius="indicator" />}
                <Icon as={isActive ? item.iconActive : item.icon} boxSize="24px" position="relative" />
              </Box>
              <Text textStyle="label" fontWeight={isActive ? 'label' : 'normal'} lineHeight="1">
                {t(item.labelKey)}
              </Text>
            </RouterLink>
          </Flex>
        )
      })}
    </Flex>
  )
}
