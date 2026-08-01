import { Flex, Heading, Text, HStack, Button, Menu, Portal, Icon } from "@chakra-ui/react"
import { Link as RouterLink, useLocation } from "react-router-dom"
import { FaGlobe, FaCheck } from "react-icons/fa6"
import { ToggleTip, ColorModeButton } from '@/components/ui'
import { FeedbackDialog } from '@/features/feedback'
import { NAV_ITEMS } from '@/constants/navigation'
import { useLanguage, type Language } from '@/i18n'

const PROFILE_NAV_ITEM = NAV_ITEMS.find((item) => item.path === '/profile')!

declare const __APP_VERSION__: string
declare const __APP_NAME__: string

const languageOptions: { label: string; value: Language }[] = [
    { label: 'Português', value: 'pt' },
    { label: 'English', value: 'en' },
    { label: 'Español', value: 'es' },
]

const LANGUAGE_CODE: Record<Language, string> = { pt: 'PT', en: 'EN', es: 'ES' }

function LanguageSwitcher() {
    const { language, setLanguage, t } = useLanguage()

    return (
        <Menu.Root closeOnSelect={true}>
            <Menu.Trigger asChild>
                <Button
                    aria-label={t('header.languageLabel')}
                    size="sm"
                    variant="ghost"
                    color={{ _light: "pasture.700", _dark: "pasture.400" }}
                    px={{ base: 1, sm: 2 }}
                    fontSize={{ base: "xs", sm: "sm" }}
                    _hover={{ bgColor: { _light: "pasture.50", _dark: "pasture.900" } }}
                >
                    <FaGlobe />
                    {LANGUAGE_CODE[language]}
                </Button>
            </Menu.Trigger>
            <Portal>
                <Menu.Positioner>
                    <Menu.Content
                        zIndex="popover"
                        borderRadius="lg"
                        boxShadow="lg"
                        bg="surface"
                        py={2}
                        minW="10rem"
                    >
                        <Menu.RadioItemGroup
                            value={language}
                            onValueChange={(e) => setLanguage(e.value as Language)}
                        >
                            {languageOptions.map((item) => (
                                <Menu.RadioItem
                                    key={item.value}
                                    value={item.value}
                                    position="relative"
                                    fontSize="sm"
                                    ps={7}
                                    pe={2}
                                    py={1}
                                    borderRadius="md"
                                    color="text"
                                    _hover={{ bg: { _light: "pasture.100", _dark: "pasture.800" } }}
                                    _highlighted={{ bg: { _light: "pasture.100", _dark: "pasture.800" } }}
                                >
                                    {item.label}
                                    <Menu.ItemIndicator>
                                        <FaCheck size={12} color="var(--chakra-colors-pasture-600)" />
                                    </Menu.ItemIndicator>
                                </Menu.RadioItem>
                            ))}
                        </Menu.RadioItemGroup>
                    </Menu.Content>
                </Menu.Positioner>
            </Portal>
        </Menu.Root>
    )
}

function ProfileLink() {
    const { pathname } = useLocation()
    const isActive = pathname === '/profile'

    return (
        <Flex
            asChild
            display={{ base: "flex", lg: "none" }}
            align="center"
            justify="center"
            boxSize="28px"
            borderRadius="full"
            color={isActive ? 'primary' : 'muted'}
            flexShrink={0}
        >
            <RouterLink to="/profile" aria-label={PROFILE_NAV_ITEM.label}>
                <Icon as={PROFILE_NAV_ITEM.icon} boxSize="20px" />
            </RouterLink>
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
            h={{ base: "60px", md: "72px" }}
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
            <HStack gap={{ base: 1, sm: 2 }} flexShrink={0}>
                <ColorModeButton />
                <FeedbackDialog />
                <LanguageSwitcher />
                <ProfileLink />
            </HStack>
        </Flex>
    )
}
