import { Box, Flex, Icon, Text } from '@chakra-ui/react'
import { Link as RouterLink } from 'react-router-dom'
import { useLanguage } from '@/i18n'
import { NAV_DRAWER_WIDTH, HEADER_TOTAL_HEIGHT_MD } from '@/constants/layout'
import { NavigationIndicator } from './NavigationIndicator'
import { type NavigationVariantProps } from './NavigationBar'

export function NavigationDrawer({ items, activePath }: NavigationVariantProps) {
  const { t } = useLanguage()

  return (
    <Flex
      as="nav"
      aria-label={t('nav.ariaLabel')}
      direction="column"
      gap={1}
      p={3}
      flexShrink={0}
      width={NAV_DRAWER_WIDTH}
      position="sticky"
      top={HEADER_TOTAL_HEIGHT_MD}
      height={`calc(100dvh - ${HEADER_TOTAL_HEIGHT_MD})`}
      overflowY="auto"
      bg="surfaceContainer"
      borderInlineEnd="1px solid"
      borderColor="border"
    >
      {items.map((item) => {
        const isActive = activePath === item.path
        return (
          <Box key={item.path} position="relative" height="56px" flexShrink={0}>
            {isActive && <NavigationIndicator borderRadius="indicatorLarge" />}
            <Flex
              asChild
              align="center"
              gap={3}
              height="100%"
              px={6}
              position="relative"
              textDecoration="none"
              color={isActive ? 'onSecondaryContainer' : 'muted'}
            >
              <RouterLink to={item.path} aria-current={isActive ? 'page' : undefined}>
                <Icon as={isActive ? item.iconActive : item.icon} boxSize="24px" />
                <Text textStyle="bodySm" fontWeight={isActive ? 'label' : 'normal'}>
                  {t(item.labelKey)}
                </Text>
              </RouterLink>
            </Flex>
          </Box>
        )
      })}
    </Flex>
  )
}
