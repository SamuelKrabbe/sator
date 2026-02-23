import { Box, Flex, Text, Heading, Button, Stack, HStack } from "@chakra-ui/react";
import { type ReactNode } from "react";
import { cultivars } from "@/data/cultivars";
import { MdOutlineGrass } from "react-icons/md";
import { FiEdit, FiTrash2 } from "react-icons/fi";

interface ActivityItem {
    icon: ReactNode;
    text: string;
}

const recentActivity: ActivityItem[] = [
    { icon: <MdOutlineGrass />, text: "Adicionou a cultivar 'Golden Harvest'" },
    { icon: <FiEdit />, text: "Atualizou os detalhes da cultivar 'Sunshine Delight'" },
    { icon: <FiTrash2 />, text: "Removeu a cultivar 'Autumn Blaze'" },
];

export default function Dashboard() {
    return (
        <Box px={8} py={8} flex="1" bg="bg" minH="100vh">
            <Flex justify="space-between" align="center" mb={6}>
                <Heading fontSize="2xl" fontWeight="700" color="text">
                    Dashboard
                </Heading>
                <Button
                    bg="pasture.100"
                    color="pasture.800"
                    borderRadius="full"
                    size="sm"
                    px={5}
                    fontWeight="600"
                    _hover={{ bg: "pasture.200" }}
                >
                    Adicionar cultivar
                </Button>
            </Flex>

            <Flex gap={6} align="stretch">
                <Box bg="pasture.100" borderRadius="2xl" p={8} flex="1" minH="160px">
                    <Text fontSize="sm" fontWeight="500" color="pasture.800" mb={3}>
                        Cultivares disponíveis
                    </Text>
                    <Heading fontSize="4xl" fontWeight="800" color="text">
                        {cultivars.length}
                    </Heading>
                </Box>

                <Box
                    bg="surface"
                    borderRadius="2xl"
                    p={6}
                    flex="1.5"
                    border="1px solid"
                    borderColor="border"
                    shadow="sm"
                >
                    <Text fontSize="sm" fontWeight="600" color="text" mb={4}>
                        Atividade recente
                    </Text>
                    <Stack gap={3}>
                        {recentActivity.map((item, i) => (
                            <HStack key={i} gap={3} align="center">
                                <Box color="muted">{item.icon}</Box>
                                <Text fontSize="sm" color="muted">{item.text}</Text>
                            </HStack>
                        ))}
                    </Stack>
                </Box>
            </Flex>
        </Box>
    );
}
