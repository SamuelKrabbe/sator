import { Box, Flex, Text, Heading, Stack, HStack, Spinner, SimpleGrid } from "@chakra-ui/react";
import { type ReactNode } from "react";
import { MdOutlineGrass, MdOutlineListAlt } from "react-icons/md";
import { FiEdit, FiTrash2, FiPlus, FiUsers } from "react-icons/fi";
import { useCultivars } from "@/hooks/cultivars";
import { useEvents } from "@/contexts/events";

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

function getActivityMeta(type: string): { icon: ReactNode; label: string } {
    const action = type.endsWith("_created") ? "created"
        : type.endsWith("_updated") ? "updated"
            : type.endsWith("_deleted") ? "deleted"
                : null;

    const icon = action === "created" ? <FiPlus />
        : action === "updated" ? <FiEdit />
            : action === "deleted" ? <FiTrash2 />
                : <FiEdit />;

    const entityRaw = type.replace(/_created|_updated|_deleted/, "").replace(/_/g, " ");
    const entityLabels: Record<string, string> = {
        "cultivar": "Cultivar",
        "cultivar details": "Detalhes do cultivar",
        "user": "Usuário",
        "partner": "Parceiro",
    };
    const entity = entityLabels[entityRaw] ?? entityRaw;

    const actionLabels: Record<string, string> = {
        created: "criado",
        updated: "atualizado",
        deleted: "deletado",
    };

    return {
        icon,
        label: action ? `${entity} ${actionLabels[action]}` : type,
    };
}

function formatDate(raw: string) {
    try {
        return new Intl.DateTimeFormat("pt-BR", {
            day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit"
        }).format(new Date(raw));
    } catch {
        return raw;
    }
}

export default function Dashboard() {
    const { cultivarsCount, isLoading: loadingCultivars, error: cultivarsError } = useCultivars();
    const usersCount = 12;
    const events = useEvents();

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
                    value={events.length}
                    icon={<FiEdit />}
                />
            </SimpleGrid>

            {/* Recent Activity */}
            <Box bg="surface" borderRadius="2xl" p={6} border="1px solid" borderColor="border" shadow="sm">
                <Text fontSize="sm" fontWeight="600" color="text" mb={4}>Atividade recente</Text>

                {events.length === 0 ? (
                    <Flex direction="column" align="center" gap={2} py={10}>
                        <Box color="pasture.300" fontSize="28px"><MdOutlineListAlt /></Box>
                        <Text fontSize="sm" color="muted">Nenhuma atividade registrada.</Text>
                    </Flex>
                ) : (
                    <Stack
                        gap={0}
                        maxH="calc(100vh - 395px)"
                        overflowY="auto"
                        css={{ "&::-webkit-scrollbar": { display: "none" }, scrollbarWidth: "none" }}
                    >
                        {events.map((item, i) => {
                            const { icon, label } = getActivityMeta(item.type);
                            return (
                                <HStack
                                    key={item.id}
                                    gap={4}
                                    py={3}
                                    borderBottom={i < events.length - 1 ? "1px solid" : "none"}
                                    borderColor="border"
                                    align="center"
                                >
                                    <Box color="pasture.700" bg="pasture.100" borderRadius="lg" p={2} fontSize="md" flexShrink={0}>
                                        {icon}
                                    </Box>
                                    <Box flex="1" minW={0}>
                                        <Text fontSize="sm" color="text" fontWeight="500" truncate>{item.payload.name}</Text>
                                        <Text fontSize="xs" color="muted">{label} por {item.created_by}</Text>
                                    </Box>
                                    <Text fontSize="xs" color="muted" flexShrink={0}>
                                        {formatDate(item.created_at)}
                                    </Text>
                                </HStack>
                            );
                        })}
                    </Stack>
                )}
            </Box>
        </Box>
    );
}
