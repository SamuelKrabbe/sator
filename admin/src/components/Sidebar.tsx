import { Box, Flex, HStack, Separator, Text, VStack } from "@chakra-ui/react";
import { MdOutlineAdminPanelSettings, MdDashboard, MdOutlineGrass, MdLogout } from "react-icons/md";
import { useNavigate, useLocation } from "react-router-dom";
import { type IconType } from "react-icons";
import { logout } from "@/api/auth";
import { useAuth } from "@/contexts/auth";

interface NavItem {
    label: string;
    path: string;
    icon: IconType;
}

const navItems: NavItem[] = [
    { label: "Visão geral", path: "/", icon: MdDashboard },
    { label: "Cultivares", path: "/cultivars", icon: MdOutlineGrass },
];

export default function Sidebar() {
    const { user, setUser } = useAuth();
    const navigate = useNavigate();
    const { pathname } = useLocation();

    const handleLogout = async () => {
        await logout()
        setUser(null)
        navigate("/sign-in");
    };

    return (
        <Flex
            direction="column"
            w="260px"
            minH="100vh"
            bg="surface"
            borderRight="1px solid"
            borderColor="border"
            flexShrink={0}
            position="relative"
        >
            {/* Header / Logo */}
            <Box px={5} pt={6} pb={5}>
                <HStack gap={3} mb={1}>
                    <Flex
                        align="center"
                        justify="center"
                        w={9}
                        h={9}
                        borderRadius="lg"
                        bg="pasture.600"
                        color="white"
                        flexShrink={0}
                    >
                        <MdOutlineAdminPanelSettings size={20} />
                    </Flex>
                    <Box>
                        <Text
                            fontWeight="700"
                            fontSize="sm"
                            color="text"
                            lineHeight="tight"
                            letterSpacing="-0.01em"
                        >
                            Calculadora SPV
                        </Text>
                        <Text fontSize="xs" color="muted" fontWeight="500">
                            Painel do administrador
                        </Text>
                    </Box>
                </HStack>
            </Box>

            <Separator />

            {/* Navigation */}
            <VStack as="nav" gap={1} px={3} pt={4} align="stretch" flex={1}>
                <Text
                    px={2}
                    mb={1}
                    fontSize="xs"
                    fontWeight="600"
                    color="muted"
                    letterSpacing="0.08em"
                    textTransform="uppercase"
                >
                    Menu
                </Text>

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
                            _hover={{
                                bg: isActive ? "pasture.50" : "gray.50",
                                color: "pasture.700",
                            }}
                            onClick={() => navigate(item.path)}
                            role="button"
                            aria-current={isActive ? "page" : undefined}
                        >
                            {isActive && (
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
                            <Text as="span">{item.label}</Text>
                        </HStack>
                    );
                })}
            </VStack>

            {/* Footer */}
            <Box px={3} py={4} borderTop="1px solid" borderColor="border">
                <HStack
                    gap={3}
                    px={3}
                    py={2.5}
                    borderRadius="md"
                    cursor="pointer"
                    color="muted"
                    fontSize="sm"
                    transition="all 0.15s ease"
                    _hover={{ bg: "red.50", color: "red.600" }}
                    onClick={handleLogout}
                    role="button"
                >
                    <Box flexShrink={0} display="flex">
                        <MdLogout size={18} />
                    </Box>
                    <Box overflow="hidden" flex={1}>
                        <Text fontWeight="600" fontSize="xs" color="text" truncate>
                            {user?.email ?? "—"}
                        </Text>
                        <Text fontSize="xs">Sair</Text>
                    </Box>
                </HStack>
            </Box>
        </Flex>
    );
}
