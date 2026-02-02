import {
    Box,
    Stack,
    Text,
    Grid,
    GridItem,
    Drawer,
    Portal,
    Button,
    CloseButton,
    Tabs,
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
            <Text fontSize="sm" fontWeight="medium" mb={2}>
                {label} ({levelLabel})
            </Text>
            <Box display="flex" gap="2px" height="24px">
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
                        <Drawer.Header>
                            <Box
                                display="flex"
                                alignItems="center"
                                justifyContent="space-between"
                                w="full"
                            >
                                <Drawer.Title>
                                    {selectedCultivar?.name}
                                </Drawer.Title>

                                <Drawer.CloseTrigger asChild>
                                    <CloseButton size="sm" />
                                </Drawer.CloseTrigger>
                            </Box>
                        </Drawer.Header>

                        <Drawer.Body pb={8}>
                            {details && (
                                <Tabs.Root
                                    defaultValue="indicators"
                                    variant="plain"
                                    css={{
                                        "--tabs-indicator-bg": "colors.pasture.50.subtle",
                                        "--tabs-indicator-shadow": "shadows.xs",
                                        "--tabs-trigger-radius": "radii.full",
                                    }}
                                    flex="1"
                                >
                                    <Tabs.List mb={6} gap={2} justifyContent="center">
                                        <Tabs.Trigger
                                            value="indicators"
                                            color="muted"
                                            px={4}
                                            _selected={{
                                                color: "primary",
                                                bg: "pasture.50",
                                                border: "1px solid",
                                                borderColor: "pasture.100",
                                            }}
                                        >
                                            Indicadores
                                        </Tabs.Trigger>
                                        <Tabs.Trigger
                                            value="details"
                                            color="muted"
                                            px={4}
                                            _selected={{
                                                color: "primary",
                                                bg: "pasture.50",
                                                border: "1px solid",
                                                borderColor: "pasture.100",
                                            }}
                                        >
                                            Detalhes Técnicos
                                        </Tabs.Trigger>
                                    </Tabs.List>

                                    <Tabs.Content value="indicators">
                                        <Stack gap={7}>
                                            <Box>
                                                <Stack gap={7}>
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
                                        </Stack>
                                    </Tabs.Content>

                                    <Tabs.Content value="details">
                                        <Stack gap={7}>
                                            {/* Growth Form & Usage */}
                                            <Grid templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)' }} gap={4}>
                                                <GridItem>
                                                    <Box>
                                                        <Text fontSize="sm" color="gray.600" mb={1}>
                                                            Forma de Crescimento
                                                        </Text>
                                                        <Text fontSize="lg" fontWeight="medium">
                                                            {details.growthForm}
                                                        </Text>
                                                    </Box>
                                                </GridItem>
                                                <GridItem>
                                                    <Box>
                                                        <Text fontSize="sm" color="gray.600" mb={1}>
                                                            Utilização
                                                        </Text>
                                                        <Text fontSize="lg" fontWeight="medium">
                                                            {details.usage}
                                                        </Text>
                                                    </Box>
                                                </GridItem>
                                            </Grid>

                                            {/* Key Metrics Grid */}
                                            <Grid templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)' }} gap={4}>
                                                <GridItem>
                                                    <Box borderWidth="1px" borderRadius="lg" p={4}>
                                                        <Text fontSize="sm" color="gray.600" mb={1}>
                                                            Altura
                                                        </Text>
                                                        <Text fontSize="lg" fontWeight="semibold">
                                                            {details.height.minCm} a {details.height.maxCm} cm
                                                        </Text>
                                                    </Box>
                                                </GridItem>

                                                <GridItem>
                                                    <Box borderWidth="1px" borderRadius="lg" p={4}>
                                                        <Text fontSize="sm" color="gray.600" mb={1}>
                                                            Precipitação pluviométrica
                                                        </Text>
                                                        <Text fontSize="lg" fontWeight="semibold">
                                                            Acima de {details.rainfallRequirement.minMmPerYear} mm por ano
                                                        </Text>
                                                    </Box>
                                                </GridItem>

                                                <GridItem>
                                                    <Box borderWidth="1px" borderRadius="lg" p={4}>
                                                        <Text fontSize="sm" color="gray.600" mb={1}>
                                                            Teor de proteína da matéria seca
                                                        </Text>
                                                        <Text fontSize="lg" fontWeight="semibold">
                                                            {details.dryMatterProtein.minPercent} a {details.dryMatterProtein.maxPercent}%
                                                        </Text>
                                                    </Box>
                                                </GridItem>

                                                <GridItem>
                                                    <Box borderWidth="1px" borderRadius="lg" p={4}>
                                                        <Text fontSize="sm" color="gray.600" mb={1}>
                                                            Profundidade da semeadura
                                                        </Text>
                                                        <Text fontSize="lg" fontWeight="semibold">
                                                            {details.sowingDepth.minCm} a {details.sowingDepth.maxCm} cm
                                                        </Text>
                                                    </Box>
                                                </GridItem>

                                                <GridItem>
                                                    <Box borderWidth="1px" borderRadius="lg" p={4}>
                                                        <Text fontSize="sm" color="gray.600" mb={1}>
                                                            Ciclo vegetativo
                                                        </Text>
                                                        <Text fontSize="lg" fontWeight="semibold">
                                                            {details.growthCycle}
                                                        </Text>
                                                    </Box>
                                                </GridItem>

                                                <GridItem>
                                                    <Box borderWidth="1px" borderRadius="lg" p={4}>
                                                        <Text fontSize="sm" color="gray.600" mb={1}>
                                                            Produção de forragem
                                                        </Text>
                                                        <Text fontSize="lg" fontWeight="semibold">
                                                            {details.forageProduction.minTonMsHaYear} a {details.forageProduction.maxTonMsHaYear} toneladas ms/ha/ano
                                                        </Text>
                                                    </Box>
                                                </GridItem>
                                            </Grid>
                                        </Stack>
                                    </Tabs.Content>
                                </Tabs.Root>
                            )}
                        </Drawer.Body>
                        <Drawer.Footer
                            px={0}
                            pb="calc(env(safe-area-inset-bottom) + 0.5rem)"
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
