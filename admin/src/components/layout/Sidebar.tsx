import {
    Box, Flex, HStack, Separator, Text, VStack, IconButton, Image,
} from "@chakra-ui/react";
import {
    MdAccountCircle, MdLogout,
    MdChevronLeft, MdChevronRight,
} from "react-icons/md";
import type { FlexProps } from "@chakra-ui/react";
import { useState } from "react";
import { Link as RouterLink, useLocation } from "react-router-dom";
import { useAuth } from "@/features/auth/context";
import { useBreakpointValue } from "@chakra-ui/react";
import { NAV_ITEMS, type NavItem } from '@/constants/navigation';
import { useImageURL } from "@/features/images";
import { useLanguage } from "@/i18n";
import { AccountSurface } from "./AccountSurface";

const SIDEBAR_COLLAPSED_KEY = "sator-admin-sidebar-collapsed";

const groupedNav = NAV_ITEMS.reduce<Record<string, NavItem[]>>((acc, item) => {
  if (item.section !== "mobile") {
    const key = item.section ?? "Outros";
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
  }
  return acc;
}, {});

export function Sidebar() {
    const { pathname } = useLocation();
    const { t } = useLanguage();
    const { handleLogout } = useAuth();

    // App.tsx CSS-hides this whole component below `lg` rather than
    // unmounting it, but AccountSurface's Popover/Drawer.Root stays
    // subscribed to the same URL param regardless of visibility — mounting
    // it here too would leave two dialogs reacting to one open state (see
    // the matching check and comment on Header's isSidebarVisible).
    const isSidebarVisible = useBreakpointValue({ base: false, lg: true }, { ssr: false }) ?? false;

    const isDesktop = useBreakpointValue({ base: false, xl: true });
    // A stored value is a manual override, so absence has to keep falling
    // through to the isDesktop default rather than resolving to false.
    const [manualOverride, setManualOverride] = useState<boolean | null>(() => {
        const stored = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
        if (stored === "true") return false;
        if (stored === "false") return true;
        return null;
    });
    const isOpen = manualOverride ?? isDesktop ?? false;

    const toggle = () => {
        const next = !isOpen;
        setManualOverride(next);
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(!next));
    };

    const collapseOnMobile = () => {
        if (!isDesktop) setManualOverride(false);
    };

    return (
        <>
            <Flex
                direction="column"
                position="sticky"
                w={isOpen ? "260px" : "68px"}
                h="full"
                top={0}
                bg="surface"
                borderRight="1px solid"
                borderColor="border"
                flexShrink={0}
                transition="width 0.2s cubic-bezier(0.4, 0, 0.2, 1)"
                overflow="visible"
                zIndex="sticky"
                boxShadow={isOpen ? "sm" : "none"}
            >
                <IconButton
                    size="xs"
                    variant="solid"
                    bg="surface"
                    color="muted"
                    border="1px solid"
                    borderColor="border"
                    aria-label={isOpen ? t('sidebar.collapseMenu') : t('sidebar.expandMenu')}
                    _hover={{ bg: "border", color: "text" }}
                    onClick={toggle}
                    borderRadius="full"
                    position="absolute"
                    top="20px"
                    right="-12px"
                    zIndex="sticky"
                    boxShadow="sm"
                >
                    {isOpen ? <MdChevronLeft size={14} /> : <MdChevronRight size={14} />}
                </IconButton>

                {/* Navigation */}
                <VStack as="nav" gap={0} px={isOpen ? 3 : 2} pt={5} pb={2} align="stretch" flex={1} overflowY="auto">
                    {Object.entries(groupedNav).map(([section, items]) => (
                        <Box key={section} mb={3}>
                            {isOpen && (
                                <Text
                                    px={2}
                                    mb={1.5}
                                    fontSize="10px"
                                    fontWeight="700"
                                    color="muted"
                                    letterSpacing="0.1em"
                                    textTransform="uppercase"
                                >
                                    {section === "management" ? t('sidebar.sectionManagement') : section}
                                </Text>
                            )}

                            <VStack gap={0.5} align="stretch">
                                {items.map((item) => {
                                    const isActive = pathname === item.path;
                                    const Icon = isActive ? item.iconActive : item.icon;

                                    return (
                                        <HStack
                                            asChild
                                            key={item.path}
                                            gap={3}
                                            px={isOpen ? 3 : 0}
                                            py={2.5}
                                            borderRadius="lg"
                                            color={isActive ? { _light: "pasture.700", _dark: "pasture.300" } : "muted"}
                                            bg={isActive ? { _light: "pasture.50", _dark: "pasture.900" } : "transparent"}
                                            fontWeight={isActive ? "600" : "400"}
                                            fontSize="sm"
                                            transition="all 0.12s ease"
                                            justify={isOpen ? "flex-start" : "center"}
                                            textDecoration="none"
                                            _hover={{
                                                bg: isActive ? { _light: "pasture.50", _dark: "pasture.900" } : "border",
                                                color: isActive ? { _light: "pasture.700", _dark: "pasture.300" } : "text",
                                            }}
                                        >
                                            <RouterLink
                                                to={item.path}
                                                // The visible label is dropped when collapsed, so the name
                                                // has to come from here or the row is an unlabelled icon.
                                                aria-label={t(item.labelKey)}
                                                aria-current={isActive ? "page" : undefined}
                                                onClick={collapseOnMobile}
                                            >
                                                <Box
                                                    color={isActive ? { _light: "pasture.600", _dark: "pasture.400" } : "muted"}
                                                    flexShrink={0}
                                                    display="flex"
                                                    transition="color 0.12s ease"
                                                >
                                                    <Icon size={18} />
                                                </Box>
                                                {isOpen && (
                                                    <Text as="span" lineHeight="1">
                                                        {t(item.labelKey)}
                                                    </Text>
                                                )}
                                            </RouterLink>
                                        </HStack>
                                    );
                                })}
                            </VStack>
                        </Box>
                    ))}
                </VStack>

                <Separator borderColor="border" />

                {/* Account footer */}
                <Flex
                    px={isOpen ? 3 : 2}
                    py={3}
                    gap={1}
                    align="center"
                    direction={isOpen ? "row" : "column"}
                >
                    {isSidebarVisible && (
                        <>
                            <Box flex={isOpen ? 1 : undefined} minW={0}>
                                <AccountSurface trigger={<AccountFooterRow isOpen={isOpen} />} />
                            </Box>
                            {/* Sign out stays a one-click action next to the row
                                rather than only inside the account panel; it
                                cannot live inside the row itself, which is
                                already a button. */}
                            <IconButton
                                aria-label={t('sidebar.signOut')}
                                variant="ghost"
                                size="sm"
                                color="muted"
                                flexShrink={0}
                                _hover={{ bg: "dangerContainer", color: "onDangerContainer" }}
                                onClick={handleLogout}
                            >
                                <MdLogout size={16} />
                            </IconButton>
                        </>
                    )}
                </Flex>
            </Flex>
        </>
    );
}

// Popover.Trigger asChild clones this element and hands it the trigger id,
// ref and onClick as props — dropping them left the sidebar's account row
// rendering fine and opening nothing.
function AccountFooterRow({ isOpen, ref, ...props }: { isOpen: boolean } & FlexProps & { ref?: React.Ref<HTMLDivElement> }) {
    const { user } = useAuth();
    const { url: avatarUrl } = useImageURL(user?.avatar_image_id);
    const { t } = useLanguage();

    return (
        <Flex
            as="button"
            ref={ref}
            aria-label={t('account.trigger')}
            w="full"
            {...props}
            align="center"
            justify={isOpen ? "flex-start" : "center"}
            gap={3}
            px={2}
            py={2}
            borderRadius="lg"
            color="muted"
            transition="all 0.12s ease"
            _hover={{ bg: "border", color: "text" }}
        >
            {/* Avatar circle */}
            <Flex
                align="center"
                justify="center"
                w={8}
                h={8}
                borderRadius="full"
                bg={{ _light: "green.100", _dark: "green.800" }}
                color={{ _light: "green.700", _dark: "green.300" }}
                flexShrink={0}
                fontWeight="700"
                fontSize="xs"
                letterSpacing="0.05em"
                overflow="hidden"
            >
                {avatarUrl ? (
                    <Image
                        src={avatarUrl}
                        alt={user?.name ?? user?.email ?? "Avatar"}
                        w="full"
                        h="full"
                        objectFit="cover"
                        borderRadius="full"
                    />
                ) : user?.name ? (
                    user.name.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase()
                ) : (
                    <MdAccountCircle size={18} />
                )}
            </Flex>

            {isOpen && (
                <Box overflow="hidden" flex={1}>
                    {user?.name && (
                        <Text fontWeight="600" fontSize="sm" color="text" lineClamp={1}>
                            {user.name}
                        </Text>
                    )}
                    <Text fontSize="11px" color="muted" lineClamp={1}>
                        {user?.email ?? "—"}
                    </Text>
                </Box>
            )}
        </Flex>
    );
}
