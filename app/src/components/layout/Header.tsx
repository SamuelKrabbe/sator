import { Flex, Heading, Text, HStack, Button, Menu, Portal } from "@chakra-ui/react"
import { LuGlobe, LuCheck } from "react-icons/lu"
import { ToggleTip, ColorModeButton } from '@/components/ui'
import { FeedbackDialog } from '@/features/feedback'
import { useLanguage, type Language } from '@/i18n'
import { HEADER_HEIGHT } from '@/constants/layout'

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
                    size="md"
                    variant="ghost"
                    color={{ _light: "pasture.700", _dark: "pasture.400" }}
                    minH="44px"
                    px={{ base: 2, sm: 3 }}
                    fontSize={{ base: "xs", sm: "sm" }}
                    _hover={{ bgColor: { _light: "pasture.50", _dark: "pasture.900" } }}
                >
                    <LuGlobe />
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
                                        <LuCheck size={12} color="var(--chakra-colors-pasture-600)" />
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
            <HStack gap={{ base: 1, sm: 2 }} flexShrink={0}>
                <ColorModeButton />
                {/* Task 6 removes this render entirely; controlled from AccountPanel in Task 4 */}
                <FeedbackDialog open={false} onOpenChange={() => {}} />
                <LanguageSwitcher />
            </HStack>
        </Flex>
    )
}
