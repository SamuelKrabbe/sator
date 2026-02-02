import { useState } from 'react'
import { Box, Card, Stack, Text } from '@chakra-ui/react'
import { Button, CloseButton, Drawer, Portal } from "@chakra-ui/react"
import { cultivars } from '@/data/cultivars'
import { type Cultivar } from '@/types/index'
import CultivarDetails from '@/components/CultivarDetails'

export default function CultivarList() {
    const [selectedCultivarId, setSelectedCultivarId] = useState<string | null>(null)
    const [isOpen, setIsOpen] = useState(false)

    const handleCultivarClick = (cultivarId: string) => {
        setSelectedCultivarId(cultivarId)
        setIsOpen(true)
    }

    return (
        <>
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
                        <CultivarCard
                            key={cultivar.id}
                            cultivar={cultivar}
                            onClick={() => handleCultivarClick(cultivar.id)}
                        />
                    ))}
                </Stack>
            </Box>

            <Drawer.Root>
                <Drawer.Trigger asChild>
                    <Button variant="outline" size="sm">
                        Open Drawer
                    </Button>
                </Drawer.Trigger>
                <Portal>
                    <Drawer.Backdrop />
                    <Drawer.Positioner>
                        <Drawer.Content>
                            <Drawer.Header>
                                <Drawer.Title>Drawer Title</Drawer.Title>
                            </Drawer.Header>
                            <Drawer.Body>
                                <p>
                                    Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do
                                    eiusmod tempor incididunt ut labore et dolore magna aliqua.
                                </p>
                            </Drawer.Body>
                            <Drawer.Footer>
                                <Button variant="outline">Cancel</Button>
                                <Button>Save</Button>
                            </Drawer.Footer>
                            <Drawer.CloseTrigger asChild>
                                <CloseButton size="sm" />
                            </Drawer.CloseTrigger>
                        </Drawer.Content>
                    </Drawer.Positioner>
                </Portal>
            </Drawer.Root>

            <CultivarDetails
                selectedCultivarId={selectedCultivarId}
                isOpen={isOpen}
                onOpenChange={setIsOpen}
            />
        </>
    )
}

interface CultivarCardProps {
    cultivar: Cultivar
    onClick: () => void
}

function CultivarCard({ cultivar, onClick }: CultivarCardProps) {
    return (
        <Card.Root
            borderRadius="lg"
            bg="white"
            border="1px solid"
            borderColor="pasture.100"
            _hover={{ borderColor: "pasture.300", boxShadow: "sm" }}
            transition="all 0.2s"
            cursor="pointer"
            onClick={onClick}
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
                                {cultivar.pmsPodium.toLocaleString()}
                            </Text>
                        </Box>
                        <Box flex={1} bg="gray.50" p={2} borderRadius="md">
                            <Text fontSize="xs" color="gray.700" mb={0.5} translate="no">
                                PMS Golden
                            </Text>
                            <Text fontSize="sm" fontWeight="bold" color="gray.800">
                                {cultivar.pmsGolden.toLocaleString()}
                            </Text>
                        </Box>
                    </Stack>
                </Stack>
            </Card.Body>
        </Card.Root>
    )
}
