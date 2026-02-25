import { Box, Flex, Text, Heading, Stack, HStack, Spinner, SimpleGrid } from "@chakra-ui/react";
import { type ReactNode } from "react";
import { MdOutlineGrass } from "react-icons/md";
import { FiEdit, FiTrash2, FiPlus, FiUsers } from "react-icons/fi";
import { useCultivars } from "@/hooks/cultivars";
// import { useUsers } from "@/hooks/users";
// import { useActivity } from "@/hooks/activity";

interface StatCardProps {
    label: string;
    value: ReactNode;
    icon: ReactNode;
    bg?: string;
    color?: string;
}

function StatCard({ label, value, icon, bg = "surface", color = "text" }: StatCardProps) {
    return (
        <Box bg={bg} borderRadius="2xl" p={6} border="1px solid" borderColor="border" shadow="sm">
            <HStack justify="space-between" align="flex-start" mb={4}>
                <Text fontSize="sm" fontWeight="500" color="muted">{label}</Text>
                <Box color={color} fontSize="lg">{icon}</Box>
            </HStack>
            <Heading fontSize="3xl" fontWeight="800" color="text">{value}</Heading>
        </Box>
    );
}

const activityIcons: Record<string, ReactNode> = {
    create: <FiPlus />,
    update: <FiEdit />,
    delete: <FiTrash2 />,
};

// Replace with your real activity hook shape
interface Activity {
    id: string;
    type: "create" | "update" | "delete";
    user: string;
    description: string;
    timestamp: string;
}

export default function Dashboard() {
    const { cultivarsCount, isLoading: loadingCultivars, error: cultivarsError } = useCultivars();
    // Replace these with your real hooks:
    const usersCount = 12; // useUsers()
    const activity: Activity[] = [
        { id: "1", type: "create", user: "Ana Silva", description: "Adicionou a cultivar 'Golden Harvest'", timestamp: "há 2h" },
        { id: "2", type: "update", user: "Carlos Mendes", description: "Atualizou 'Sunshine Delight'", timestamp: "há 5h" },
        { id: "3", type: "delete", user: "Ana Silva", description: "Removeu a cultivar 'Autumn Blaze'", timestamp: "ontem" },
        { id: "4", type: "create", user: "João Pereira", description: "Adicionou a cultivar 'Red Storm'", timestamp: "ontem" },
    ];

    const statValue = (loading: boolean, error: unknown, value: ReactNode) =>
        loading ? <Spinner size="sm" /> : error ? "—" : value;

    return (
        <Box px={8} py={8} flex="1" bg="bg" minH="100vh">
            <Flex justify="space-between" align="center" mb={8}>
                <Box>
                    <Heading fontSize="2xl" fontWeight="700" color="text">Visão geral</Heading>
                    <Text fontSize="sm" color="muted" mt={1}>Resumo dos dados do sistema</Text>
                </Box>
            </Flex>

            {/* Stat Cards */}
            <SimpleGrid columns={{ base: 1, md: 3 }} gap={4} mb={6}>
                <StatCard
                    label="Cultivares disponíveis"
                    value={statValue(loadingCultivars, cultivarsError, cultivarsCount)}
                    icon={<MdOutlineGrass />}
                    bg="pasture.100"
                    color="pasture.700"
                />
                <StatCard
                    label="Usuários ativos"
                    value={usersCount}
                    icon={<FiUsers />}
                />
                <StatCard
                    label="Ações registradas"
                    value={activity.length}
                    icon={<FiEdit />}
                />
            </SimpleGrid>

            {/* Recent Activity */}
            <Box bg="surface" borderRadius="2xl" p={6} border="1px solid" borderColor="border" shadow="sm">
                <Text fontSize="sm" fontWeight="600" color="text" mb={4}>Atividade recente</Text>
                <Stack gap={0}>
                    {activity.map((item, i) => (
                        <HStack
                            key={item.id}
                            gap={4}
                            py={3}
                            borderBottom={i < activity.length - 1 ? "1px solid" : "none"}
                            borderColor="border"
                            align="center"
                        >
                            <Box
                                color="pasture.700"
                                bg="pasture.100"
                                borderRadius="lg"
                                p={2}
                                fontSize="md"
                                flexShrink={0}
                            >
                                {activityIcons[item.type]}
                            </Box>
                            <Box flex="1">
                                <Text fontSize="sm" color="text" fontWeight="500">{item.description}</Text>
                                <Text fontSize="xs" color="muted">{item.user}</Text>
                            </Box>
                            <Text fontSize="xs" color="muted" flexShrink={0}>{item.timestamp}</Text>
                        </HStack>
                    ))}
                </Stack>
            </Box>
        </Box>
    );
}
