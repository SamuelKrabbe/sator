import { Flex, Text, HStack, Image, type FlexProps } from "@chakra-ui/react"
import { MdAccountCircle } from "react-icons/md"
import { ToggleTip } from '@/components/ui'
import { useLanguage } from '@/i18n'
import { useAuth } from '@/features/auth'
import { useImageURL } from '@/features/images'
import { UnseenDot, useWhatsNew } from '@/features/whatsNew'
import { logoPlateBg } from '@/utils'
import { HEADER_HEIGHT } from '@/constants/layout'
import { HistorySurface } from '@/features/history/components/HistorySurface'
import { AccountSurface } from './AccountSurface'
import { OfflineIndicator } from './OfflineIndicator'

declare const __APP_NAME__: string

// `Popover.Trigger asChild` clones id, ref and onClick onto its child: dropping
// them left the account panel dead on desktop, where the surface is a popover.
function AccountTrigger(props: FlexProps) {
    const { t } = useLanguage()
    const { brand } = useAuth()
    const { hasUnseen } = useWhatsNew()
    const { url: brandLogoUrl } = useImageURL(brand?.logo_image_id)
    const initials = brand?.name?.split(' ').slice(0, 2).map((word) => word[0]).join('').toUpperCase()

    return (
        <Flex
            as="button"
            {...props}
            aria-label={t(hasUnseen ? 'account.triggerUnseen' : 'account.trigger')}
            position="relative"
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
                // Which plate is the brand's own choice, measured in admin/; initials and
                // the fallback icon keep the tonal chip.
                bg={brandLogoUrl ? logoPlateBg(brand?.logo_plate) : 'secondaryContainer'}
                color="onSecondaryContainer"
                borderWidth={brandLogoUrl ? '1px' : undefined}
                borderColor="border"
                p={brandLogoUrl ? '3px' : undefined}
            >
                {brandLogoUrl ? (
                    // contain, not cover: cover crops a logo's edges to fill a
                    // circle it was never drawn for.
                    <Image src={brandLogoUrl} alt="" maxW="full" maxH="full" objectFit="contain" />
                ) : initials ? (
                    <Text textStyle="label">{initials}</Text>
                ) : (
                    <MdAccountCircle size={18} />
                )}
            </Flex>
            {hasUnseen ? <UnseenDot position="absolute" top="2.5" insetEnd="2.5" border="2px solid" borderColor="surface" boxSizing="content-box" /> : null}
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
            // Sticky pins to the viewport, so the inset must live here — on an ancestor the
            // header slides under the status bar once the page scrolls.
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
              {/* A button, not a div, or the tip is unreachable from the keyboard; a span, since
                  a heading cannot sit inside one. */}
              <HStack as="button" gap={{ base: 1, sm: 2 }} align="center" alignSelf="stretch" minW={0} flex="1 1 auto" overflow="hidden" cursor="pointer">
                  <Text as="span" textStyle="sectionTitle" color="primary" lineHeight="shorter" truncate>
                    {__APP_NAME__}
                  </Text>
              </HStack>
            </ToggleTip>
            <HStack gap={1} flexShrink={0}>
                <OfflineIndicator />
                <HistorySurface />
                <AccountSurface trigger={<AccountTrigger />} />
            </HStack>
        </Flex>
    )
}
