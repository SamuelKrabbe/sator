import {
    Box,
    Stack,
    Text,
    Heading,
    Grid,
    GridItem,
    Progress,
    Drawer,
    Portal,
    Button,
    CloseButton,
    Separator
} from '@chakra-ui/react';

import { cultivars } from '@/data/cultivars';
import { cultivarDetails } from '@/data/cultivar-details';

interface CultivarDetailsProps {
    selectedCultivarId: string | null;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
}

export default function CultivarDetails({
    selectedCultivarId,
    isOpen,
    onOpenChange,
}: CultivarDetailsProps) {
    const selectedCultivar = cultivars.find((c) => c.id === selectedCultivarId);
    const details = selectedCultivarId ? cultivarDetails[selectedCultivarId] : null;

    const getIndicatorColor = (value: number) => {
        if (value >= 15) return 'green';
        if (value >= 10) return 'yellow';
        return 'red';
    };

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
                                <Stack gap={6}>

                                    {/* Indicators Section */}
                                    <Box>
                                        <Heading size="md" mb={4}>
                                            Indicadores de performance
                                        </Heading>
                                        <Stack gap={4}>
                                            <Box>
                                                <Box display="flex" justifyContent="space-between" mb={1}>
                                                    <Text fontSize="sm" fontWeight="medium">
                                                        Fertilidade do solo
                                                    </Text>
                                                    <Text fontSize="sm" color="gray.600">
                                                        {details.indicators.soilFertility}/20
                                                    </Text>
                                                </Box>
                                                <Progress.Root
                                                    value={(details.indicators.soilFertility / 20) * 100}
                                                    colorPalette={getIndicatorColor(details.indicators.soilFertility)}
                                                    size="md"
                                                    borderRadius="full"
                                                />
                                            </Box>

                                            <Box>
                                                <Box display="flex" justifyContent="space-between" mb={1}>
                                                    <Text fontSize="sm" fontWeight="medium">
                                                        Digestibilidade
                                                    </Text>
                                                    <Text fontSize="sm" color="gray.600">
                                                        {details.indicators.digestibility}/20
                                                    </Text>
                                                </Box>
                                                <Progress.Root
                                                    value={(details.indicators.digestibility / 20) * 100}
                                                    colorPalette={getIndicatorColor(details.indicators.digestibility)}
                                                    size="md"
                                                    borderRadius="full"
                                                />
                                            </Box>

                                            <Box>
                                                <Box display="flex" justifyContent="space-between" mb={1}>
                                                    <Text fontSize="sm" fontWeight="medium">
                                                        Palatabilidade
                                                    </Text>
                                                    <Text fontSize="sm" color="gray.600">
                                                        {details.indicators.palatability}/20
                                                    </Text>
                                                </Box>
                                                <Progress.Root
                                                    value={(details.indicators.palatability / 20) * 100}
                                                    colorPalette={getIndicatorColor(details.indicators.palatability)}
                                                    size="md"
                                                    borderRadius="full"
                                                />
                                            </Box>

                                            <Box>
                                                <Box display="flex" justifyContent="space-between" mb={1}>
                                                    <Text fontSize="sm" fontWeight="medium">
                                                        Tolerância à seca
                                                    </Text>
                                                    <Text fontSize="sm" color="gray.600">
                                                        {details.indicators.droughtTolerance}/20
                                                    </Text>
                                                </Box>
                                                <Progress.Root
                                                    value={(details.indicators.droughtTolerance / 20) * 100}
                                                    colorPalette={getIndicatorColor(details.indicators.droughtTolerance)}
                                                    size="md"
                                                    borderRadius="full"
                                                />
                                            </Box>

                                            <Box>
                                                <Box display="flex" justifyContent="space-between" mb={1}>
                                                    <Text fontSize="sm" fontWeight="medium">
                                                        Tolerância ao frio
                                                    </Text>
                                                    <Text fontSize="sm" color="gray.600">
                                                        {details.indicators.coldTolerance}/20
                                                    </Text>
                                                </Box>
                                                <Progress.Root
                                                    value={(details.indicators.coldTolerance / 20) * 100}
                                                    colorPalette={getIndicatorColor(details.indicators.coldTolerance)}
                                                    size="md"
                                                    borderRadius="full"
                                                />
                                            </Box>

                                            <Box>
                                                <Box display="flex" justifyContent="space-between" mb={1}>
                                                    <Text fontSize="sm" fontWeight="medium">
                                                        Resistência à cigarrinha
                                                    </Text>
                                                    <Text fontSize="sm" color="gray.600">
                                                        {details.indicators.spittlebugTolerance}/20
                                                    </Text>
                                                </Box>
                                                <Progress.Root
                                                    value={(details.indicators.spittlebugTolerance / 20) * 100}
                                                    colorPalette={getIndicatorColor(details.indicators.spittlebugTolerance)}
                                                    size="md"
                                                    borderRadius="full"
                                                />
                                            </Box>
                                        </Stack>
                                    </Box>

                                    <Separator />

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
