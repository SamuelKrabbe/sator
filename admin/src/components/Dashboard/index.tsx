import { Box, Flex, Text, Heading, Stack, HStack, Spinner, SimpleGrid } from "@chakra-ui/react";
import { type ReactNode } from "react";
import { MdOutlineGrass, MdOutlineListAlt } from "react-icons/md";
import { FiEdit, FiUsers, FiAlertCircle } from "react-icons/fi";
import { useCultivars } from "@/hooks/cultivars";
import { useEvents } from "@/contexts/events";
import { getActivityMeta, getEventName, getUserLabel, formatTime, groupByDate } from "@/components/Dashboard/helpers";
import { useUsers } from "@/hooks/users";
import type { UserResponse } from "@/types";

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

function ActivityError() {
    return (
        <Flex direction="column" align="center" gap={2} py={10} color="red.400">
            <FiAlertCircle size={24} />
            <Text fontSize="sm">Erro ao carregar atividades.</Text>
        </Flex>
    );
}

function ActivityEmpty() {
    return (
        <Flex direction="column" align="center" gap={2} py={10}>
            <Box color="pasture.300" fontSize="28px"><MdOutlineListAlt /></Box>
            <Text fontSize="sm" color="muted" textAlign="center">Nenhuma atividade registrada.</Text>
        </Flex>
    );
}

export default function Dashboard() {
    const { cultivars, cultivarsCount, isLoading: loadingCultivars, error: cultivarsError } = useCultivars();
    const { users, usersIncludeDeleted, isLoading: loadingUsers, error: usersError } = useUsers();
    const { events, isLoading: loadingEvents, error: eventsError } = useEvents();

    const groupedEvents = groupByDate(events);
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
                <StatCard
                    label="Ações registradas"
                    value={statValue(loadingEvents, eventsError, events.length)}
                    icon={<FiEdit />}
                />
            </SimpleGrid>

            {/* Recent Activity */}
            <Box bg="surface" borderRadius="2xl" p={{ base: 4, md: 6 }} border="1px solid" borderColor="border" shadow="sm">
                <HStack justify="space-between" align="center" mb={4}>
                    <Text fontSize={{ base: "md", md: "sm" }} fontWeight="600" color="text">
                        Atividade recente
                    </Text>
                </HStack>

                {loadingEvents ? (
                    <Flex justify="center" py={10}><Spinner /></Flex>
                ) : eventsError ? (
                    <ActivityError />
                ) : events.length === 0 ? (
                    <ActivityEmpty />
                ) : (
                  <Stack
                      gap={0}
                      maxH={{ base: "60vh", md: "calc(100vh - 420px)" }}
                      overflowY="auto"
                      css={{ "&::-webkit-scrollbar": { display: "none" }, scrollbarWidth: "none" }}
                  >
                        {groupedEvents.map(({ label: dateLabel, items }) => (
                            <Box key={dateLabel}>
                                {/* Date group header */}
                                <Text
                                    fontSize="xs"
                                    fontWeight="600"
                                    color="muted"
                                    textTransform="uppercase"
                                    letterSpacing="wide"
                                    py={2}
                                    mt={2}
                                >
                                    {dateLabel}
                                </Text>

                                {items.map((item, i) => {
                                    const { icon, iconColor, label } = getActivityMeta(item.type, item.payload, cultivars);
                                    const name = getEventName(item.payload, cultivars);
                                    return (
                                        <HStack
                                            key={item.id}
                                            gap={{ base: 3, md: 4 }}
                                            py={3}
                                            px={{ base: 1, md: 2 }}
                                            borderRadius="lg"
                                            borderBottom={i < items.length - 1 ? "1px solid" : "none"}
                                            borderColor="border"
                                            align="center"
                                            cursor="default"
                                            transition="background 0.15s"
                                            _hover={{ bg: "pasture.50" }}
                                        >
                                            <Box
                                                bg={`${iconColor}.100`}
                                                color={`${iconColor}.700`}
                                                borderRadius="lg"
                                                p={2}
                                                fontSize="md"
                                                flexShrink={0}
                                            >
                                                {icon}
                                            </Box>
                                            <Box flex="1" minW={0}>
                                                <Text fontSize="sm" color="text" fontWeight="500" truncate>
                                                    {name}
                                                </Text>
                                                <Text fontSize="xs" color="muted" truncate>
                                                    {label} por {getUserLabel(usersIncludeDeleted, item.created_by)}
                                                </Text>
                                            </Box>
                                            <Text fontSize="xs" color="muted" flexShrink={0}>
                                                {formatTime(item.created_at)}
                                            </Text>
                                        </HStack>
                                    );
                                })}
                            </Box>
                        ))}
                    </Stack>
                )}
            </Box>
        </Box>
    );
}
