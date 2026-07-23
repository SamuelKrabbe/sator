import { Box, Card, Flex, Stack, Text } from '@chakra-ui/react'
import { useState, lazy, memo, useCallback } from 'react'
import { MdOutlineListAlt } from "react-icons/md";
import { toDisplayFormat } from '@/utils/formatting'
import { useLanguage } from '@/i18n'
import { type CultivarResponse, useCultivars } from '@/features/cultivars'

const CultivarDetails = lazy(() => 
  import('@/features/cultivars')
  .then(module => ({ default: module.CultivarDetails }))
);

export function CultivarList() {
    const { t } = useLanguage();
    const { cultivars, cultivarsCount } = useCultivars();
    const [selectedCultivarId, setSelectedCultivarId] = useState<string | null>(null)
    const [isOpen, setIsOpen] = useState(false)

    const handleCultivarClick = useCallback((cultivarId: string) => {
        setSelectedCultivarId(cultivarId)
        setIsOpen(true)
    }, [])

    return (
        <>
            <Box maxW="7xl" mx="auto" minH="100vh">
                <Box mb={4}>
                    <Text fontSize="xs" color={{ _light: "pasture.600", _dark: "pasture.400" }}>
                        {cultivarsCount}{' '}
                        {cultivarsCount === 1 ? t('cultivars.cultivarAvailable') : t('cultivars.cultivarsAvailable')}
                    </Text>
                </Box>
                <Flex wrap="wrap" justify="center" gap={3}>
                    {cultivars.map((cultivar) => (
                        <CultivarCard
                            key={cultivar.id}
                            cultivar={cultivar}
                            onClick={() => handleCultivarClick(cultivar.id)}
                        />
                    ))}
                </Flex>
            </Box>

                <CultivarDetails
                    selectedCultivarId={selectedCultivarId}
                    isOpen={isOpen}
                    onOpenChange={setIsOpen}
                />
        </>
    )
}

interface CultivarCardProps {
    cultivar: CultivarResponse
    onClick: () => void
}

const CultivarCard = memo(function CultivarCard({ cultivar, onClick }: CultivarCardProps) {
    const { t, locale } = useLanguage();

    return (
        <Card.Root
            role="button"
            tabIndex={0}
            width={{ base: '100%', md: 'calc(50% - 6px)', xl: 'calc(33.333% - 8px)' }}
            borderRadius="lg"
            bg="surface"
            border="1px solid"
            borderColor="border"
            cursor="pointer"
            transition="all 0.15s ease"
            _hover={{ borderColor: "pasture.300", boxShadow: "sm" }}
            _active={{
                transform: "scale(0.98)",
                bg: "border",
            }}
            onClick={onClick}
        >
            <Card.Body p={3}>
                <Stack gap={2}>
                    {/* Title row */}
                    <Stack direction="row" justify="space-between" alignItems="center">
                      <Text fontSize="sm" fontWeight="semibold" color={{ _light: "pasture.800", _dark: "pasture.200" }} translate="no">
                          {cultivar.name}
                      </Text>
                      <Stack direction="row" align="center" gap={1} color={{ _light: "pasture.600", _dark: "pasture.400" }}>
                          <MdOutlineListAlt size={14} />
                          <Text fontSize="xs" fontWeight="600">
                              {t('cultivars.details')}
                          </Text>
                      </Stack>
                    </Stack>

                    {/* Stats */}
                    <Stack direction="row" gap={3}>
                        <Box flex={1} bg={{ _light: "pasture.50", _dark: "pasture.900" }} p={2} borderRadius="md">
                            <Text fontSize="xs" color={{ _light: "pasture.700", _dark: "pasture.300" }} mb={0.5} translate="no">
                                PMS Podium
                            </Text>
                            <Text fontSize="sm" fontWeight="bold" color={{ _light: "pasture.800", _dark: "pasture.200" }}>
                                {toDisplayFormat(cultivar.pms_podium, locale, 1, 1)}
                            </Text>
                        </Box>

                        <Box flex={1} bg="border" p={2} borderRadius="md">
                            <Text fontSize="xs" color="muted" mb={0.5} translate="no">
                                PMS Golden
                            </Text>
                            <Text fontSize="sm" fontWeight="bold" color="text">
                                {toDisplayFormat(cultivar.pms_golden, locale, 1, 1)}
                            </Text>
                        </Box>
                    </Stack>
                </Stack>
            </Card.Body>
        </Card.Root>
    )
})
