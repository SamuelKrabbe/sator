import {
    Box, Flex, HStack, Separator, Text, VStack, IconButton,
} from "@chakra-ui/react";
import { Tooltip } from "@/components/ui/tooltip"
import {
    MdOutlineAdminPanelSettings, MdOutlineDashboard, MdOutlineGrass,
    MdLogout, MdOutlineAccountCircle, MdOutlinePerson,
    MdChevronLeft, MdChevronRight,
} from "react-icons/md";
import { useState, useRef, useEffect } from "react";
import { FiUsers } from "react-icons/fi";
import { FaRegHandshake } from "react-icons/fa";
import { useNavigate, useLocation } from "react-router-dom";
import { type IconType } from "react-icons";
import { logout } from "@/api/auth";
import { useAuth } from "@/contexts/auth";
import { useBreakpointValue } from "@chakra-ui/react";

interface NavItem {
    label: string;
    path: string;
    icon: IconType;
    section?: string;
}

const navItems: NavItem[] = [
    { label: "Visão geral", path: "/", icon: MdOutlineDashboard, section: "Principal" },
    { label: "Usuários", path: "/users", icon: FiUsers, section: "Gestão" },
    { label: "Cultivares", path: "/cultivars", icon: MdOutlineGrass, section: "Gestão" },
    { label: "Parceiros", path: "/partners", icon: FaRegHandshake, section: "Gestão" },
];

// Group items by section
const groupedNav = navItems.reduce<Record<string, NavItem[]>>((acc, item) => {
    const key = item.section ?? "Outros";
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
}, {});

export default function Sidebar() {
    const navigate = useNavigate();
    const { user, setUser } = useAuth();
    const { pathname } = useLocation();
    const [accountMenuOpen, setAccountMenuOpen] = useState(false);
    const accountMenuRef = useRef<HTMLDivElement>(null);

    const isDesktop = useBreakpointValue({ base: false, xl: true });
    const [manualOverride, setManualOverride] = useState<boolean | null>(null);
    const isOpen = manualOverride ?? isDesktop ?? false;

    const toggle = () => setManualOverride(!isOpen);

    // Close account menu when clicking outside
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
                setAccountMenuOpen(false);
            }
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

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
            {/* Mobile overlay */}
            {isOpen && (
                <Box
                    display={{ base: "block", xl: "none" }}
                    position="fixed"
                    inset={0}
                    zIndex="overlay"
                    bg="blackAlpha.400"
                    backdropFilter="blur(2px)"
                    onClick={toggle}
                />
            )}

            <Flex
                direction="column"
                w={isOpen ? "260px" : "68px"}
                h="100vh"
                top={0}
                position="sticky"
                bg="white"
                borderRight="1px solid"
                borderColor="gray.100"
                flexShrink={0}
                transition="width 0.2s cubic-bezier(0.4, 0, 0.2, 1)"
                overflow="hidden"
                zIndex="sticky"
                boxShadow={isOpen ? "sm" : "none"}
            >
                {/* Logo / Brand */}
                <Box px={isOpen ? 4 : 3} pt={5} pb={4}>
                    <HStack gap={3} justify={isOpen ? "space-between" : "center"}>
                        <HStack gap={3} minW={0}>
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
                                <Box minW={0}>
                                    <Text
                                        fontWeight="700"
                                        fontSize="sm"
                                        color="gray.900"
                                        lineHeight="tight"
                                        letterSpacing="-0.02em"
                                        lineClamp={1}
                                    >
                                        Calculadora SPV
                                    </Text>
                                    <Text fontSize="11px" color="gray.400" fontWeight="500" letterSpacing="0.02em">
                                        Painel do administrador
                                    </Text>
                                </Box>
                            )}
                        </HStack>

                        {isOpen && (
                            <IconButton
                                size="xs"
                                variant="ghost"
                                color="gray.400"
                                aria-label={isOpen ? "Recolher menu" : "Expandir menu"}
                                _hover={{ bg: "gray.100", color: "gray.600" }}
                                onClick={toggle}
                                borderRadius="md"
                            >
                                {isOpen ? <MdChevronLeft size={16} /> : <MdChevronRight size={16} />}
                            </IconButton>
                        )}
                    </HStack>
                </Box>

                <Separator borderColor="gray.100" />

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
                                    color="gray.400"
                                    letterSpacing="0.1em"
                                    textTransform="uppercase"
                                >
                                    {section}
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
                                            color={isActive ? "green.700" : "gray.500"}
                                            bg={isActive ? "green.50" : "transparent"}
                                            fontWeight={isActive ? "600" : "400"}
                                            fontSize="sm"
                                            transition="all 0.12s ease"
                                            justify={isOpen ? "flex-start" : "center"}
                                            _hover={{
                                                bg: isActive ? "green.50" : "gray.50",
                                                color: isActive ? "green.700" : "gray.700",
                                            }}
                                            onClick={() => handleNavigation(item.path)}
                                            role="button"
                                            aria-current={isActive ? "page" : undefined}
                                        >
                                            <Box
                                                color={isActive ? "green.600" : "gray.400"}
                                                flexShrink={0}
                                                display="flex"
                                                transition="color 0.12s ease"
                                            >
                                                <Icon size={18} />
                                            </Box>
                                            {isOpen && (
                                                <Text as="span" lineHeight="1">
                                                    {item.label}
                                                </Text>
                                            )}
                                        </HStack>
                                    );

                                    return isOpen ? (
                                        <Box key={item.path}>{inner}</Box>
                                    ) : (
                                        <Tooltip key={item.path} content={item.label} showArrow={true} >
                                            <Box>{inner}</Box>
                                        </Tooltip>
                                    );
                                })}
                            </VStack>
                        </Box>
                    ))}
                </VStack>

                <Separator borderColor="gray.100" />

                {/* Account footer */}
                <Box px={isOpen ? 3 : 2} py={3} position="relative" ref={accountMenuRef}>
                    {/* Account menu popup */}
                    {accountMenuOpen && (
                        <Box
                            position="absolute"
                            bottom="calc(100% + 8px)"
                            left={isOpen ? 3 : 2}
                            right={isOpen ? 3 : 2}
                            bg="white"
                            border="1px solid"
                            borderColor="gray.100"
                            borderRadius="xl"
                            boxShadow="0 4px 24px rgba(0,0,0,0.08), 0 1px 4px rgba(0,0,0,0.04)"
                            overflow="hidden"
                            zIndex="popover"
                        >
                            {/* User info header inside menu */}
                            {isOpen && (
                                <>
                                    <Box px={3} py={3} bg="gray.50">
                                        <Text fontWeight="600" fontSize="sm" color="gray.900" lineClamp={1}>
                                            {user?.name ?? "—"}
                                        </Text>
                                        <Text fontSize="xs" color="gray.400" lineClamp={1}>
                                            {user?.email ?? "—"}
                                        </Text>
                                    </Box>
                                    <Separator borderColor="gray.100" />
                                </>
                            )}

                            <Box
                                px={3}
                                py={2.5}
                                cursor="pointer"
                                fontSize="sm"
                                color="gray.600"
                                transition="all 0.12s ease"
                                _hover={{ bg: "gray.50", color: "gray.900" }}
                                onClick={() => { setAccountMenuOpen(false); navigate("/profile"); }}
                                role="button"
                            >
                                <HStack gap={2.5}>
                                    <MdOutlinePerson size={15} />
                                    <Text fontSize="sm">Meu perfil</Text>
                                </HStack>
                            </Box>

                            <Separator borderColor="gray.100" />

                            <Box
                                px={3}
                                py={2.5}
                                cursor="pointer"
                                fontSize="sm"
                                color="gray.500"
                                transition="all 0.12s ease"
                                _hover={{ bg: "red.50", color: "red.600" }}
                                onClick={handleLogout}
                                role="button"
                            >
                                <HStack gap={2.5}>
                                    <MdLogout size={15} />
                                    <Text fontSize="sm">Sair da conta</Text>
                                </HStack>
                            </Box>
                        </Box>
                    )}

                    {/* Account trigger */}
                    <Tooltip
                        content={!isOpen ? (user?.name ?? "Conta") : undefined}
                        showArrow={true}
                        disabled={isOpen}
                    >
                        <HStack
                            gap={3}
                            px={2}
                            py={2}
                            borderRadius="lg"
                            cursor="pointer"
                            color="gray.600"
                            transition="all 0.12s ease"
                            justify={isOpen ? "flex-start" : "center"}
                            _hover={{ bg: "gray.50", color: "gray.900" }}
                            onClick={() => setAccountMenuOpen((v) => !v)}
                            bg={accountMenuOpen ? "gray.50" : "transparent"}
                            role="button"
                            aria-label="Menu da conta"
                        >
                            {/* Avatar circle */}
                            <Flex
                                align="center"
                                justify="center"
                                w={8}
                                h={8}
                                borderRadius="full"
                                bg="green.100"
                                color="green.700"
                                flexShrink={0}
                                fontWeight="700"
                                fontSize="xs"
                                letterSpacing="0.05em"
                            >
                                {user?.name
                                    ? user.name.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase()
                                    : <MdOutlineAccountCircle size={18} />
                                }
                            </Flex>

                            {isOpen && (
                                <Box overflow="hidden" flex={1}>
                                    <Text fontWeight="600" fontSize="sm" color="gray.800" lineClamp={1}>
                                        {user?.name ?? "—"}
                                    </Text>
                                    <Text fontSize="11px" color="gray.400" lineClamp={1}>
                                        {user?.email ?? "—"}
                                    </Text>
                                </Box>
                            )}
                        </HStack>
                    </Tooltip>
                </Box>
            </Flex>
        </>
    );
}
