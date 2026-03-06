import { useState, lazy, Suspense, memo, useCallback } from 'react'
import { Box, Card, Stack, Text, IconButton } from '@chakra-ui/react'
import { type CultivarResponse } from '@/types/index'
import { FaChevronCircleRight } from "react-icons/fa"
import { toDisplayFormat } from '@/utils'
import { APP_LOCALE } from '@/i18n/locale'
import { useCultivars } from '@/contexts/cultivars'

const CultivarDetails = lazy(() => import('@/components/CultivarDetails'))

export default function CultivarList() {
    const { cultivars, cultivarsCount } = useCultivars();
    const [selectedCultivarId, setSelectedCultivarId] = useState<string | null>(null)
    const [isOpen, setIsOpen] = useState(false)

    const handleCultivarClick = useCallback((cultivarId: string) => {
        setSelectedCultivarId(cultivarId)
        setIsOpen(true)
    }, [])

    return (
        <>
            <Box maxW="md" mx="auto" minH="100vh">
                <Box mb={4}>
                    <Text fontSize="xs" color="pasture.600">
                        {cultivarsCount} cultivares disponíveis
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

            {/* Only loaded when a cultivar is first clicked */}
            <Suspense fallback={null}>
                <CultivarDetails
                    selectedCultivarId={selectedCultivarId}
                    isOpen={isOpen}
                    onOpenChange={setIsOpen}
                />
            </Suspense>
        </>
    )
}

interface CultivarCardProps {
    cultivar: CultivarResponse
    onClick: () => void
}

const CultivarCard = memo(function CultivarCard({ cultivar, onClick }: CultivarCardProps) {
    return (
        <Card.Root
            role="button"
            tabIndex={0}
            borderRadius="lg"
            bg="white"
            border="1px solid"
            borderColor="pasture.100"
            cursor="pointer"
            transition="all 0.15s ease"
            _hover={{ borderColor: "pasture.300", boxShadow: "sm" }}
            _active={{
                transform: "scale(0.98)",
                bg: "gray.50",
            }}
            onClick={onClick}
        >
            <Card.Body p={3}>
                <Stack gap={2}>
                    {/* Title row */}
                    <Stack direction="row" justify="space-between" alignItems="center">
                        <Text
                            fontSize="sm"
                            fontWeight="semibold"
                            color="pasture.800"
                            translate="no"
                        >
                            {cultivar.name}
                        </Text>

                        <IconButton
                            aria-label="Ver detalhes"
                            size="sm"
                            variant="ghost"
                            color="pasture.400"
                            _hover={{ bgColor: "pasture.50" }}
                        >
                            <FaChevronCircleRight />
                        </IconButton>
                    </Stack>

                    {/* Stats */}
                    <Stack direction="row" gap={3}>
                        <Box flex={1} bg="pasture.50" p={2} borderRadius="md">
                            <Text fontSize="xs" color="pasture.700" mb={0.5} translate="no">
                                PMS Podium
                            </Text>
                            <Text fontSize="sm" fontWeight="bold" color="pasture.800">
                                {toDisplayFormat(cultivar.pms_podium, APP_LOCALE, 1, 1)}
                            </Text>
                        </Box>

                        <Box flex={1} bg="gray.50" p={2} borderRadius="md">
                            <Text fontSize="xs" color="gray.700" mb={0.5} translate="no">
                                PMS Golden
                            </Text>
                            <Text fontSize="sm" fontWeight="bold" color="gray.800">
                                {toDisplayFormat(cultivar.pms_golden, APP_LOCALE, 1, 1)}
                            </Text>
                        </Box>
                    </Stack>
                </Stack>
            </Card.Body>
        </Card.Root>
    )
})
