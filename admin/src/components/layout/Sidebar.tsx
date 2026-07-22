import {
    Box, Flex, HStack, Separator, Text, VStack, IconButton, Image,
} from "@chakra-ui/react";
import {
    MdOutlineAdminPanelSettings,
    MdLogout, MdOutlineAccountCircle,
    MdChevronLeft, MdChevronRight,
} from "react-icons/md";
import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { logout } from "@/features/auth/api";
import { useAuth } from "@/features/auth/context";
import { useBreakpointValue } from "@chakra-ui/react";
import { NAV_ITEMS, type NavItem } from '@/constants/navigation';
import { useImageURL } from "@/features/images";
import { useLanguage } from "@/i18n";

const groupedNav = NAV_ITEMS.reduce<Record<string, NavItem[]>>((acc, item) => {
  if (item.section !== "mobile") {
    const key = item.section ?? "Outros";
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
  }
  return acc;
}, {});

export function Sidebar() {
    const navigate = useNavigate();
    const { user, setUser } = useAuth();
    const { pathname } = useLocation();
    const { url: avatarUrl } = useImageURL(user?.avatar_image_id);
    const { t } = useLanguage();

    const isDesktop = useBreakpointValue({ base: false, xl: true });
    const [manualOverride, setManualOverride] = useState<boolean | null>(null);
    const isOpen = manualOverride ?? isDesktop ?? false;

    const toggle = () => setManualOverride(!isOpen);

    const handleLogout = async () => {
        await logout();
        setUser(null);
        navigate("/sign-in");
    };

    const handleNavigation = (path: string) => {
        navigate(path);
        // Auto-close on mobile after navigation
        if (!isDesktop) setManualOverride(false);
    };

    return (
        <>
            <Flex
                direction="column"
                w={isOpen ? "260px" : "68px"}
                h="full"
                top={0}
                position="sticky"
                bg="surface"
                borderRight="1px solid"
                borderColor="border"
                flexShrink={0}
                transition="width 0.2s cubic-bezier(0.4, 0, 0.2, 1)"
                overflow="hidden"
                zIndex="sticky"
                boxShadow={isOpen ? "sm" : "none"}
            >
                {/* Logo / Brand */}
                <Box px={isOpen ? 4 : 3} pt={5} pb={4}>
                    <HStack gap={3} justify={isOpen ? "space-between" : "center"}>
                        <Flex
                            align="center"
                            justify="center"
                            w={9}
                            h={9}
                            borderRadius="10px"
                            bg="green.700"
                            color="white"
                            flexShrink={0}
                            cursor="pointer"
                            onClick={toggle}
                            _hover={{ bg: "green.800" }}
                            transition="background 0.15s ease"
                        >
                            <MdOutlineAdminPanelSettings size={19} />
                        </Flex>

                        {isOpen && (
                            <IconButton
                                size="xs"
                                variant="ghost"
                                color="muted"
                                aria-label={isOpen ? t('sidebar.collapseMenu') : t('sidebar.expandMenu')}
                                _hover={{ bg: "border", color: "text" }}
                                onClick={toggle}
                                borderRadius="md"
                            >
                                {isOpen ? <MdChevronLeft size={16} /> : <MdChevronRight size={16} />}
                            </IconButton>
                        )}
                    </HStack>
                </Box>

                <Separator borderColor="border" />

                {/* Navigation */}
                <VStack as="nav" gap={0} px={isOpen ? 3 : 2} pt={3} pb={2} align="stretch" flex={1} overflowY="auto">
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
                                    const Icon = item.icon;

                                    const inner = (
                                        <HStack
                                            key={item.path}
                                            gap={3}
                                            px={isOpen ? 3 : 0}
                                            py={2.5}
                                            borderRadius="lg"
                                            cursor="pointer"
                                            color={isActive ? { _light: "pasture.700", _dark: "pasture.300" } : "muted"}
                                            bg={isActive ? { _light: "pasture.50", _dark: "pasture.900" } : "transparent"}
                                            fontWeight={isActive ? "600" : "400"}
                                            fontSize="sm"
                                            transition="all 0.12s ease"
                                            justify={isOpen ? "flex-start" : "center"}
                                            _hover={{
                                                bg: isActive ? { _light: "pasture.50", _dark: "pasture.900" } : "border",
                                                color: isActive ? { _light: "pasture.700", _dark: "pasture.300" } : "text",
                                            }}
                                            onClick={() => handleNavigation(item.path)}
                                            role="button"
                                            aria-current={isActive ? "page" : undefined}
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
                                        </HStack>
                                    );

                                    return isOpen ? (
                                        <Box key={item.path}>{inner}</Box>
                                    ) : (
                                        <Box key={item.path}>{inner}</Box>
                                    );
                                })}
                            </VStack>
                        </Box>
                    ))}
                </VStack>

                <Separator borderColor="border" />

                {/* Account footer */}
                <Box px={isOpen ? 3 : 2} py={3}>
                    <HStack gap={2} align="center">
                        <HStack
                            flex={1}
                            minW={0}
                            gap={3}
                            px={2}
                            py={2}
                            borderRadius="lg"
                            cursor="pointer"
                            color="muted"
                            transition="all 0.12s ease"
                            justify={isOpen ? "flex-start" : "center"}
                            _hover={{ bg: "border", color: "text" }}
                            onClick={() => handleNavigation("/profile")}
                            role="button"
                            aria-label={t('sidebar.myProfile')}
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
                                    <MdOutlineAccountCircle size={18} />
                                )}
                            </Flex>

                            {isOpen && (
                                <Box overflow="hidden" flex={1}>
                                    {user?.name && (
                                        <Text fontWeight="600" fontSize="sm" color="text" lineClamp={1}>
                                            {user?.name ?? "—"}
                                        </Text>
                                    )}
                                    <Text fontSize="11px" color="muted" lineClamp={1}>
                                        {user?.email ?? "—"}
                                    </Text>
                                </Box>
                            )}
                        </HStack>

                        {isOpen && (
                            <IconButton
                                size="xs"
                                variant="ghost"
                                color="muted"
                                aria-label={t('sidebar.signOut')}
                                borderRadius="md"
                                flexShrink={0}
                                _hover={{ bg: { _light: "red.50", _dark: "red.900" }, color: { _light: "red.600", _dark: "red.300" } }}
                                onClick={handleLogout}
                            >
                                <MdLogout size={16} />
                            </IconButton>
                        )}
                    </HStack>
                </Box>
            </Flex>
        </>
    );
}
