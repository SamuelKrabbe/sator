import { Box, Flex, Text, Heading, HStack, Spinner, SimpleGrid } from "@chakra-ui/react";
import { type ReactNode } from "react";
import { MdOutlineGrass } from "react-icons/md";
import { FiUsers } from "react-icons/fi";
import { useCultivars } from "@/features/cultivars/hooks";
import { useUsers } from "@/features/users/hooks";
import type { UserResponse } from "@/features/users/types";

interface StatCardProps {
    label: string;
    value: ReactNode;
    icon: ReactNode;
    bg?: string;
    color?: string;
}

function StatCard({ label, value, icon, bg = "surface", color = "text" }: StatCardProps) {
    return (
        <Box bg={bg} borderRadius="2xl" p={{ base: 3, md: 6 }} border="1px solid" borderColor="border" shadow="sm">

            {/* base–xs: icon + number */}
            <HStack justify="space-between" align="center" display={{ base: "flex", sm: "none", md: "none" }}>
                <Box color={color} fontSize="lg">{icon}</Box>
                <Heading fontSize="xl" fontWeight="800" color="text" lineHeight="1">{value}</Heading>
            </HStack>

            {/* xs–md */}
            <Box display={{ base: "none", sm: "flex", md: "none" }} flexDirection="column" h="full">
                <Text fontSize="xs" fontWeight="500" color="muted" lineHeight="tight">
                    {label}
                </Text>
                <HStack justify="space-between" align="center" mt="auto" pt={2}>
                    <Box color={color} fontSize="lg">{icon}</Box>
                    <Heading fontSize="xl" fontWeight="800" color="text" lineHeight="1">{value}</Heading>
                </HStack>
            </Box>

            {/* md+ */}
            <Box display={{ base: "none", md: "flex" }} flexDirection="column" h="full">
                <HStack justify="space-between" align="flex-start" mb={4}>
                    <Text fontSize="sm" fontWeight="500" color="muted" lineHeight="tight">{label}</Text>
                    <Box color={color} fontSize="xl">{icon}</Box>
                </HStack>
                <Heading fontSize="3xl" fontWeight="800" color="text" lineHeight="1" mt="auto">{value}</Heading>
            </Box>
        </Box>
    );
}

function statValue(loading: boolean, error: unknown, value: ReactNode): ReactNode {
    if (loading) return <Spinner size="sm" mt={2} />;
    if (error) return <Box as="span" color="red.400">—</Box>;
    return value;
}

export default function Dashboard() {
    const { cultivarsCount, isLoading: loadingCultivars, error: cultivarsError } = useCultivars();
    const { users, isLoading: loadingUsers, error: usersError } = useUsers();

    const activeUsers: UserResponse[] = users.filter(u => u.pending === false);

    return (
        <Box px={{ base: 2, md: 8 }} py={{ base: 5, md: 8 }} flex="1" bg="bg" minH="100vh">
            {/* Header */}
            <Flex
                direction={{ base: "column", md: "row" }}
                justify="space-between"
                align={{ base: "flex-start", md: "center" }}
                gap={3}
                mb={{ base: 5, md: 8 }}
            >
                <Box>
                    <Heading fontSize={{ base: "xl", md: "2xl" }} fontWeight="700" color="text">
                        Visão geral
                    </Heading>
                    <Text fontSize="sm" color="muted" mt={1}>Resumo dos dados do sistema</Text>
                </Box>
            </Flex>

            {/* Stat Cards */}
            <SimpleGrid columns={3} gap={{ base: 2, md: 3 }} mb={{ base: 4, md: 6 }}>
                <StatCard
                    label="Cultivares disponíveis"
                    value={statValue(loadingCultivars, cultivarsError, cultivarsCount)}
                    icon={<MdOutlineGrass />}
                    bg="pasture.100"
                    color="pasture.700"
                />
                <StatCard
                    label="Usuários ativos"
                    value={statValue(loadingUsers, usersError, activeUsers.length)}
                    icon={<FiUsers />}
                />
            </SimpleGrid>
        </Box>
    );
}
