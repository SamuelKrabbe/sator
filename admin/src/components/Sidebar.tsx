import { Box, Flex, HStack, Separator, Text, VStack, IconButton } from "@chakra-ui/react";
import {
    MdOutlineAdminPanelSettings,
    MdOutlineDashboard,
    MdOutlineGrass,
    MdLogout,
    MdClose,
} from "react-icons/md";
import { FiUsers } from "react-icons/fi";
import { FaRegHandshake } from "react-icons/fa";
import { useNavigate, useLocation } from "react-router-dom";
import { type IconType } from "react-icons";
import { logout } from "@/api/auth";
import { useAuth } from "@/contexts/auth";
import { useState } from "react";
import { useBreakpointValue } from "@chakra-ui/react";

interface NavItem {
    label: string;
    path: string;
    icon: IconType;
}

const navItems: NavItem[] = [
    { label: "Visão geral", path: "/", icon: MdOutlineDashboard },
    { label: "Usuários", path: "/users", icon: FiUsers },
    { label: "Cultivares", path: "/cultivars", icon: MdOutlineGrass },
    { label: "Parceiros", path: "/partners", icon: FaRegHandshake },
];

export default function Sidebar() {
    const { user, setUser } = useAuth();
    const navigate = useNavigate();
    const { pathname } = useLocation();

    const isDesktop = useBreakpointValue({ base: false, xl: true });
    const [manualOverride, setManualOverride] = useState<boolean | null>(null);

    const isOpen = manualOverride ?? isDesktop ?? false;

    const toggle = () => setManualOverride(!isOpen);
    // const close = () => setManualOverride(false);

    const handleLogout = async () => {
        await logout();
        setUser(null);
        navigate("/sign-in");
    };

    return (
        <>
            {/* Invisible overlay to close sidebar on mobile */}
            {isOpen && (
                <Box
                    display={{ base: "block", xl: "none" }}
                    position="fixed"
                    inset={0}
                    zIndex="overlay"
                    onClick={() => toggle()}
                />
            )}

            <Flex
                direction="column"
                w={isOpen ? "260px" : "64px"}
                h="100vh"
                top={0}
                position="sticky"
                bg="surface"
                borderRight="1px solid"
                borderColor="border"
                flexShrink={0}
                transition="width 0.2s ease"
                overflow="hidden"
                zIndex="sticky"
            >
                {/* Header */}
                <Box px={isOpen ? 5 : 3} pt={6} pb={5}>
                    <HStack gap={3} mb={1} justify={isOpen ? "flex-start" : "center"}>
                        <Flex
                            align="center"
                            justify="center"
                            w={9}
                            h={9}
                            borderRadius="lg"
                            bg="pasture.600"
                            color="white"
                            flexShrink={0}
                            cursor="pointer"
                            onClick={() => toggle()}
                        >
                            <MdOutlineAdminPanelSettings size={20} />
                        </Flex>
                        {isOpen && (
                            <Box flex={1}>
                                <Text fontWeight="700" fontSize="sm" color="text" lineHeight="tight" letterSpacing="-0.01em">
                                    Calculadora SPV
                                </Text>
                                <Text fontSize="xs" color="muted" fontWeight="500">
                                    Painel do administrador
                                </Text>
                            </Box>
                        )}
                        {isOpen && (
                            <IconButton
                                size="sm" variant="ghost" color="muted"
                                w={7} h={7} minW={7} aria-label="Fechar menu" _hover={{ bg: "border" }}
                                onClick={() => toggle()}
                            >
                                <MdClose />
                            </IconButton>
                        )}
                    </HStack>
                </Box>

                <Separator />

                {/* Navigation */}
                <VStack as="nav" gap={1} px={isOpen ? 3 : 2} pt={4} align="stretch" flex={1}>
                    {isOpen && (
                        <Text px={2} mb={1} fontSize="xs" fontWeight="600" color="muted" letterSpacing="0.08em" textTransform="uppercase">
                            Menu
                        </Text>
                    )}

                    {navItems.map((item) => {
                        const isActive = pathname === item.path;
                        const Icon = item.icon;

                        return (
                            <HStack
                                key={item.path}
                                gap={3}
                                px={3}
                                py={2.5}
                                borderRadius="md"
                                cursor="pointer"
                                position="relative"
                                color={isActive ? "pasture.700" : "muted"}
                                bg={isActive ? "pasture.50" : "transparent"}
                                fontWeight={isActive ? "600" : "400"}
                                fontSize="sm"
                                transition="all 0.15s ease"
                                justify={isOpen ? "flex-start" : "center"}
                                _hover={{ bg: isActive ? "pasture.50" : "gray.50", color: "pasture.700" }}
                                onClick={() => navigate(item.path)}
                                role="button"
                                aria-current={isActive ? "page" : undefined}
                                title={!isOpen ? item.label : undefined}
                            >
                                {isActive && isOpen && (
                                    <Box
                                        position="absolute"
                                        left={0}
                                        top="20%"
                                        bottom="20%"
                                        w="3px"
                                        borderRadius="full"
                                        bg="pasture.600"
                                    />
                                )}
                                <Box color={isActive ? "pasture.600" : "inherit"} flexShrink={0} display="flex">
                                    <Icon size={18} />
                                </Box>
                                {isOpen && <Text as="span">{item.label}</Text>}
                            </HStack>
                        );
                    })}
                </VStack>

                {/* Footer */}
                <Box px={isOpen ? 3 : 2} py={4} borderTop="1px solid" borderColor="border">
                    <HStack
                        gap={3}
                        px={3}
                        py={2.5}
                        borderRadius="md"
                        cursor="pointer"
                        color="muted"
                        fontSize="sm"
                        transition="all 0.15s ease"
                        justify={isOpen ? "flex-start" : "center"}
                        _hover={{ bg: "red.50", color: "red.600" }}
                        onClick={handleLogout}
                        role="button"
                        title={!isOpen ? "Sair" : undefined}
                    >
                        <Box flexShrink={0} display="flex">
                            <MdLogout size={18} />
                        </Box>
                        {isOpen && (
                            <Box overflow="hidden" flex={1}>
                                <Text fontWeight="600" fontSize="xs" color="text" truncate>
                                    {user?.email ?? "—"}
                                </Text>
                                <Text fontSize="xs">Sair</Text>
                            </Box>
                        )}
                    </HStack>
                </Box>
            </Flex>
        </>
    );
}
