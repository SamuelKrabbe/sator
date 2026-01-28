import { Box, Card, Stack, Text } from '@chakra-ui/react'
import { cultivars } from '@/data/cultivars'
import { type Cultivar } from '@/types/index';

export default function CultivarList() {
    return (
        <Box
            maxW="md"
            mx="auto"
            minH="100vh"
        >
            <Box mb={4}>
                <Text fontSize="xs" color="pasture.600">
                    {cultivars.length} cultivares disponíveis
                </Text>
            </Box>

            <Stack gap={2}>
                {cultivars.map((cultivar) => (
                    <CultivarCard key={cultivar.id} cultivar={cultivar} />
                ))}
            </Stack>
        </Box>
    )
}

interface CultivarCardProps {
    cultivar: Cultivar
}

function CultivarCard({ cultivar }: CultivarCardProps) {
    return (
        <Card.Root
            borderRadius="lg"
            bg="white"
            border="1px solid"
            borderColor="pasture.100"
            _hover={{ borderColor: "pasture.300", boxShadow: "sm" }}
            transition="all 0.2s"
        >
            <Card.Body p={3}>
                <Stack gap={2}>
                    <Stack direction="row" justify="space-between" alignItems="center">
                        <Text fontSize="sm" fontWeight="semibold" color="pasture.800" translate="no">
                            {cultivar.name}
                        </Text>
                    </Stack>

                    <Stack direction="row" gap={3}>
                        <Box flex={1} bg="pasture.50" p={2} borderRadius="md">
                            <Text fontSize="xs" color="pasture.700" mb={0.5} translate="no">
                                PMS Podium
                            </Text>
                            <Text fontSize="sm" fontWeight="bold" color="pasture.800">
                                {cultivar.pmsPodium.toLocaleString('pt-BR')}
                            </Text>
                        </Box>

                        <Box flex={1} bg="gray.50" p={2} borderRadius="md">
                            <Text fontSize="xs" color="gray.700" mb={0.5} translate="no">
                                PMS Golden
                            </Text>
                            <Text fontSize="sm" fontWeight="bold" color="gray.800">
                                {cultivar.pmsGolden.toLocaleString('pt-BR')}
                            </Text>
                        </Box>
                    </Stack>
                </Stack>
            </Card.Body>
        </Card.Root>
    )
}
