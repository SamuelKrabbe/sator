import { Box, Flex, HStack, Separator, Text, VStack } from "@chakra-ui/react";
import { MdOutlineAdminPanelSettings, MdDashboard, MdOutlineGrass } from "react-icons/md";
import { type IconType } from "react-icons";

export type Page = "dashboard" | "cultivars";

interface NavItem {
    label: string;
    page: Page;
    icon: IconType;
}

const navItems: NavItem[] = [
    { label: "Dashboard", page: "dashboard", icon: MdDashboard },
    { label: "Cultivares", page: "cultivars", icon: MdOutlineGrass },
];

interface SidebarProps {
    activePage: Page;
    onNavigate: (page: Page) => void;
}

export default function Sidebar({ activePage, onNavigate }: SidebarProps) {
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
                    const isActive = activePage === item.page;
                    const Icon = item.icon;

                    return (
                        <HStack
                            key={item.page}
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
                            onClick={() => onNavigate(item.page)}
                            role="button"
                            aria-current={isActive ? "page" : undefined}
                        >
                            {/* Active indicator bar */}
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

                            <Box
                                color={isActive ? "pasture.600" : "inherit"}
                                flexShrink={0}
                                display="flex"
                            >
                                <Icon size={18} />
                            </Box>

                            <Text as="span">{item.label}</Text>
                        </HStack>
                    );
                })}
            </VStack>

            {/* Footer */}
            <Box px={5} py={4} borderTop="1px solid" borderColor="border">
                <Text fontSize="xs" color="muted">
                    v1.0.0
                </Text>
            </Box>
        </Flex>
    );
}
