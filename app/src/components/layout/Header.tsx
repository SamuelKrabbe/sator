import { Flex, Heading, Text, HStack, Image } from "@chakra-ui/react"
import { LuCircleUser } from "react-icons/lu"
import { ToggleTip } from '@/components/ui'
import { useLanguage } from '@/i18n'
import { useAuth } from '@/features/auth'
import { useImageURL } from '@/features/images'
import { HEADER_HEIGHT } from '@/constants/layout'
import { AccountSurface } from './AccountSurface'

declare const __APP_VERSION__: string
declare const __APP_NAME__: string

function AccountTrigger() {
    const { t } = useLanguage()
    const { brand } = useAuth()
    const { url: brandLogoUrl } = useImageURL(brand?.logo_image_id)
    const initials = brand?.name?.split(' ').slice(0, 2).map((word) => word[0]).join('').toUpperCase()

    return (
        <Flex
            as="button"
            aria-label={t('account.trigger')}
            align="center"
            justify="center"
            boxSize="48px"
            flexShrink={0}
            borderRadius="full"
            _hover={{ bg: 'surfaceContainer', cursor: 'pointer' }}
        >
            <Flex
                align="center"
                justify="center"
                boxSize="36px"
                borderRadius="full"
                overflow="hidden"
                bg="secondaryContainer"
                color="onSecondaryContainer"
            >
                {brandLogoUrl ? (
                    <Image src={brandLogoUrl} alt="" w="full" h="full" objectFit="cover" />
                ) : initials ? (
                    <Text textStyle="label">{initials}</Text>
                ) : (
                    <LuCircleUser size={18} />
                )}
            </Flex>
        </Flex>
    )
}

export function Header() {
    const { t } = useLanguage()

    return (
        <Flex
            as="header"
            position="sticky"
            top={0}
            zIndex="sticky"
            borderBottom="1px solid"
            borderColor="border"
            bg="surface"
            px={{ base: 3, md: 6 }}
            gap={2}
            // Sticky pins to the viewport, so the top inset has to live here —
            // on an ancestor it only offsets the initial position and the
            // header slides under the status bar as soon as the page scrolls.
            pt="env(safe-area-inset-top)"
            h={HEADER_HEIGHT}
            boxSizing="content-box"
            align="center"
            justify="space-between"
        >
            <ToggleTip
                content={t('header.tooltip')}
                contentProps={{
                    maxW: "280px",
                    textAlign: "center"
                }}
            >
              <HStack gap={{ base: 1, sm: 2 }} align="center" minW={0} flex="1 1 auto" overflow="hidden">
                  <Heading size={{ base: "sm", md: "md" }} color={{ _light: "pasture.800", _dark: "pasture.300" }} lineHeight="shorter" truncate>
                    {__APP_NAME__}
                  </Heading>
                  <Text
                      fontSize="2xs"
                      color={{ _light: "pasture.600", _dark: "pasture.300" }}
                      bg={{ _light: "pasture.50", _dark: "pasture.900" }}
                      border="1px solid"
                      borderColor={{ _light: "pasture.100", _dark: "pasture.700" }}
                      borderRadius="full"
                      px={2}
                      py="1px"
                      lineHeight="taller"
                      flexShrink={0}
                  >
                      v{__APP_VERSION__}
                  </Text>
              </HStack>
            </ToggleTip>
            <AccountSurface trigger={<AccountTrigger />} />
        </Flex>
    )
}
