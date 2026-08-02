import { Flex, Heading, Text, HStack, Button, Menu, Portal, Image } from "@chakra-ui/react";
import { Link as RouterLink, useLocation } from "react-router-dom";
import { FaGlobe, FaCheck } from "react-icons/fa6";
import { LuCrown } from "react-icons/lu";
import { MdOutlineAccountCircle } from "react-icons/md";
import { ColorModeButton, ToggleTip } from "@/components/ui";
import { useAuth } from "@/features/auth";
import { useImageURL } from "@/features/images";
import { useLanguage, type Language } from "@/i18n";

declare const __APP_VERSION__: string;
declare const __APP_NAME__: string;

const languageOptions: { label: string; value: Language }[] = [
    { label: 'Português', value: 'pt' },
    { label: 'English', value: 'en' },
    { label: 'Español', value: 'es' },
];

const LANGUAGE_CODE: Record<Language, string> = { pt: 'PT', en: 'EN', es: 'ES' };

function LanguageSwitcher() {
    const { language, setLanguage, t } = useLanguage();

    return (
        <Menu.Root closeOnSelect={true}>
            <Menu.Trigger asChild>
                <Button
                    aria-label={t('header.languageLabel')}
                    size="md"
                    variant="ghost"
                    color={{ _light: "pasture.700", _dark: "pasture.400" }}
                    minH="44px"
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
    );
}

function ProfileLink() {
    const { t } = useLanguage();
    const { user } = useAuth();
    const { pathname } = useLocation();
    const { url: avatarUrl } = useImageURL(user?.avatar_image_id);
    const isActive = pathname === "/profile";

    return (
        <Flex
            asChild
            display={{ base: "flex", lg: "none" }}
            align="center"
            justify="center"
            boxSize="44px"
            flexShrink={0}
        >
            <RouterLink to="/profile" aria-label={t('sidebar.myProfile')}>
                {/* The link owns the 44px target; the circle stays smaller so it
                    does not dominate a 52px header. */}
                <Flex
                    align="center"
                    justify="center"
                    boxSize="36px"
                    borderRadius="full"
                    overflow="hidden"
                    border="2px solid"
                    borderColor={isActive ? { _light: "pasture.600", _dark: "pasture.400" } : "transparent"}
                    bg={{ _light: "green.100", _dark: "green.800" }}
                    color={{ _light: "green.700", _dark: "green.300" }}
                >
                    {avatarUrl ? (
                        <Image src={avatarUrl} alt={user?.name ?? user?.email ?? "Avatar"} w="full" h="full" objectFit="cover" />
                    ) : (
                        <MdOutlineAccountCircle size={18} />
                    )}
                </Flex>
            </RouterLink>
        </Flex>
    );
}

export function Header() {
    const { t } = useLanguage();
    const { userIsSuperuser } = useAuth();

    return (
        <Flex
            as="header"
            flexShrink={0}
            w="full"
            h="52px"
            align="center"
            justify="space-between"
            px={{ base: 4, md: 6 }}
            bg="surface"
            borderBottom="1px solid"
            borderColor="border"
            zIndex="docked"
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
                {userIsSuperuser && (
                    <ToggleTip content={t('header.superuserTooltip')}>
                        <Flex
                            align="center"
                            justify="center"
                            w="22px"
                            h="22px"
                            borderRadius="full"
                            bg={{ _light: "yellow.100", _dark: "yellow.900" }}
                            color={{ _light: "yellow.700", _dark: "yellow.400" }}
                            flexShrink={0}
                            cursor="pointer"
                            role="button"
                            tabIndex={0}
                            aria-label={t('header.superuserTooltip')}
                        >
                            <LuCrown size={12} />
                        </Flex>
                    </ToggleTip>
                )}
            </HStack>

            <HStack gap={{ base: 1, sm: 2 }} flexShrink={0}>
                <ColorModeButton size="md" variant="ghost" color="muted" minH="44px" minW="44px" aria-label={t('header.themeLabel')} />
                <LanguageSwitcher />
                <ProfileLink />
            </HStack>
        </Flex>
    );
}
