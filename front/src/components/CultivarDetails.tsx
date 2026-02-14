import {
    Box,
    Stack,
    HStack,
    Text,
    Grid,
    Drawer,
    Portal,
    Button,
    CloseButton,
} from '@chakra-ui/react';
import { cultivars } from '@/data/cultivars';
import { cultivarDetails } from '@/data/cultivar-details';

interface CultivarDetailsProps {
    selectedCultivarId: string | null;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
}

const getIndicatorLevel = (value: number): { label: string; color: string } => {
    if (value >= 15) return { label: 'alta', color: '#22c55e' }; // green.500
    if (value >= 10) return { label: 'média', color: '#eab308' }; // yellow.500
    return { label: 'baixa', color: '#ef4444' }; // red.500
};

const IndicatorBar = ({ label, value }: { label: string; value: number }) => {
    const { label: levelLabel, color } = getIndicatorLevel(value);
    const segments = 20;
    const filledSegments = value;

    return (
        <Box>
            <Box display="flex" justifyContent="space-between" alignItems="baseline" mb={2}>
                <Text fontSize="sm" fontWeight="medium" color="gray.700">
                    {label}
                </Text>
                <Text fontSize="xs" fontWeight="semibold" color={color} textTransform="uppercase">
                    {levelLabel}
                </Text>
            </Box>
            <Box display="flex" gap="2px" height="20px">
                {Array.from({ length: segments }).map((_, index) => (
                    <Box
                        key={index}
                        flex="1"
                        bg={index < filledSegments ? color : 'gray.200'}
                        borderRadius="2px"
                        transition="background-color 0.3s"
                    />
                ))}
            </Box>
        </Box>
    );
};

const SectionHeader = ({ children }: { children: React.ReactNode }) => (
    <Text fontSize="lg" fontWeight="semibold" color="gray.800" mb={4}>
        {children}
    </Text>
);

const DetailCard = ({ label, value }: { label: string; value: string }) => (
    <Box borderWidth="1px" borderColor="gray.200" borderRadius="lg" p={4} bg="white">
        <Text fontSize="xs" color="gray.600" mb={1} textTransform="uppercase" letterSpacing="wider">
            {label}
        </Text>
        <Text fontSize="md" fontWeight="semibold" color="gray.900">
            {value}
        </Text>
    </Box>
);

export default function CultivarDetails({
    selectedCultivarId,
    isOpen,
    onOpenChange,
}: CultivarDetailsProps) {
    const selectedCultivar = cultivars.find((c) => c.id === selectedCultivarId);
    const details = selectedCultivarId ? cultivarDetails[selectedCultivarId] : null;

    return (
        <Drawer.Root
            open={isOpen}
            onOpenChange={(e) => onOpenChange(e.open)}
            placement="bottom"
            size="full"
        >
            <Portal>
                <Drawer.Backdrop />
                <Drawer.Positioner>
                    <Drawer.Content
                        pt="env(safe-area-inset-top)"
                        pb="env(safe-area-inset-bottom)"
                        pl="env(safe-area-inset-left)"
                        pr="env(safe-area-inset-right)"
                    >
                        <Drawer.Header py={5} borderBottomWidth="1px" borderColor="gray.200">
                            <HStack justify="space-between" w="full">
                                <Drawer.Title>
                                    <Text fontSize="xl" fontWeight="bold" color="gray.900">
                                        {selectedCultivar?.name}
                                    </Text>
                                </Drawer.Title>
                                <Drawer.CloseTrigger asChild>
                                    <CloseButton size="sm" />
                                </Drawer.CloseTrigger>
                            </HStack>
                        </Drawer.Header>
                        <Drawer.Body p={5} bg="gray.50">
                            {details && (
                                <Stack gap={6} maxW="1200px" mx="auto">
                                    {/* Indicators Section */}
                                    <Box bg="white" p={6} borderRadius="xl" shadow="sm">
                                        <SectionHeader>Indicadores de Desempenho</SectionHeader>
                                        <Stack gap={6}>
                                            <IndicatorBar
                                                label="Fertilidade do solo"
                                                value={details.indicators.soilFertility}
                                            />
                                            <IndicatorBar
                                                label="Digestibilidade"
                                                value={details.indicators.digestibility}
                                            />
                                            <IndicatorBar
                                                label="Palatabilidade"
                                                value={details.indicators.palatability}
                                            />
                                            <IndicatorBar
                                                label="Tolerância à seca"
                                                value={details.indicators.droughtTolerance}
                                            />
                                            <IndicatorBar
                                                label="Tolerância ao frio"
                                                value={details.indicators.coldTolerance}
                                            />
                                            <IndicatorBar
                                                label="Resistência à cigarrinha"
                                                value={details.indicators.spittlebugTolerance}
                                            />
                                        </Stack>
                                    </Box>

                                    {/* Technical Details Section */}
                                    <Box bg="white" p={6} borderRadius="xl" shadow="sm">
                                        <SectionHeader>Especificações Técnicas</SectionHeader>
                                        <Grid templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)' }} gap={4}>
                                            <DetailCard
                                                label="Forma de Crescimento"
                                                value={details.growthForm}
                                            />
                                            <DetailCard
                                                label="Utilização"
                                                value={details.usage}
                                            />
                                            <DetailCard
                                                label="Ciclo Vegetativo"
                                                value={details.growthCycle}
                                            />
                                            <DetailCard
                                                label="Altura"
                                                value={`${details.height.minCm} a ${details.height.maxCm} cm`}
                                            />
                                            <DetailCard
                                                label="Precipitação pluviométrica"
                                                value={`Acima de ${details.rainfallRequirement.minMmPerYear} mm/ano`}
                                            />
                                            <DetailCard
                                                label="Teor de proteína (MS)"
                                                value={`${details.dryMatterProtein.minPercent} a ${details.dryMatterProtein.maxPercent}%`}
                                            />
                                            <DetailCard
                                                label="Profundidade de semeadura"
                                                value={`${details.sowingDepth.minCm} a ${details.sowingDepth.maxCm} cm`}
                                            />
                                            <DetailCard
                                                label="Produção de forragem"
                                                value={`${details.forageProduction.minTonMsHaYear} a ${details.forageProduction.maxTonMsHaYear} ton MS/ha/ano`}
                                            />
                                        </Grid>
                                    </Box>
                                </Stack>
                            )}
                        </Drawer.Body>
                        <Drawer.Footer
                            px={4}
                            pb="calc(env(safe-area-inset-bottom) + 0.5rem)"
                            borderTopWidth="1px"
                            borderColor="gray.200"
                            bg="white"
                        >
                            <Button
                                variant="ghost"
                                onClick={() => onOpenChange(false)}
                                width="full"
                                color="danger"
                            >
                                Fechar
                            </Button>
                        </Drawer.Footer>
                    </Drawer.Content>
                </Drawer.Positioner>
            </Portal>
        </Drawer.Root>
    );
}
