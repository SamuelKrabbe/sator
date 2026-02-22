import { memo, useMemo, useState, useEffect } from 'react';
import {
    Box,
    Stack,
    VStack,
    HStack,
    Text,
    Grid,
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

const getIndicatorLevel = (value: number): { label: string; color: string } => {
    if (value >= 15) return { label: 'Alta', color: '#22c55e' };
    if (value >= 10) return { label: 'Média', color: '#eab308' };
    return { label: 'Baixa', color: '#ef4444' };
};

// Segmented grid bar: 20 individual segments in a single row
const IndicatorBar = memo(({ label, value }: { label: string; value: number }) => {
    const { label: levelLabel, color } = getIndicatorLevel(value);

    return (
        <Box>
            <HStack justify="space-between" alignItems="baseline" mb={2}>
                <Text fontSize="sm" fontWeight="medium" color="gray.700">
                    {label}
                </Text>
                <Text fontSize="xs" fontWeight="semibold" color={color} textTransform="uppercase">
                    {levelLabel}
                </Text>
            </HStack>
            <Box
                display="grid"
                gridTemplateColumns="repeat(20, 1fr)"
                gap="3px"
                height="14px"
            >
                {Array.from({ length: 20 }).map((_, i) => (
                    <Box
                        key={i}
                        height="100%"
                        borderRadius="2px"
                        bg={i < value ? color : 'gray.200'}
                        transition="background-color 0.2s"
                        style={{ transitionDelay: `${i * 20}ms` }}
                    />
                ))}
            </Box>
        </Box>
    );
});

const SectionHeader = memo(({
    icon,
    children
}: {
    icon?: React.ReactNode;
    children: React.ReactNode
}) => (
    <HStack gap={2} mb={5}>
        {icon}
        <Text fontSize="lg" fontWeight="600" color="gray.900" letterSpacing="-0.01em">
            {children}
        </Text>
    </HStack>
));

const DetailRow = memo(({ label, value }: { label: string; value: string }) => (
    <Box py={3.5}>
        <Text
            fontSize="xs"
            color="gray.500"
            mb={1.5}
            textTransform="uppercase"
            letterSpacing="wider"
            fontWeight="500"
        >
            {label}
        </Text>
        <Text fontSize="sm" color="gray.900" fontWeight="500" lineHeight="1.5">
            {value}
        </Text>
    </Box>
));

export default function CultivarDetails({
    selectedCultivarId,
    isOpen,
    onOpenChange,
}: CultivarDetailsProps) {
    // Defer rendering heavy content until after the drawer open animation starts
    const [shouldRender, setShouldRender] = useState(false);

    useEffect(() => {
        if (isOpen) {
            const timer = setTimeout(() => setShouldRender(true), 50);
            return () => clearTimeout(timer);
        } else {
            setShouldRender(false);
        }
    }, [isOpen]);

    // Memoize derived data — avoid recalculating on every render
    const selectedCultivar = useMemo(
        () => cultivars.find((c) => c.id === selectedCultivarId),
        [selectedCultivarId]
    );

    const details = useMemo(
        () => selectedCultivarId ? cultivarDetails[selectedCultivarId] : null,
        [selectedCultivarId]
    );

    return (
        <Drawer.Root
            open={isOpen}
            onOpenChange={(e) => onOpenChange(e.open)}
            placement="bottom"
            size="full"
            closeOnEscape={true}
        >
            <Portal>
                <Drawer.Backdrop bg="blackAlpha.600" />
                <Drawer.Positioner>
                    <Drawer.Content
                        pt="env(safe-area-inset-top)"
                        pb="env(safe-area-inset-bottom)"
                        pl="env(safe-area-inset-left)"
                        pr="env(safe-area-inset-right)"
                        overflow="hidden"
                    >
                        <Drawer.Header
                            py={5}
                            px={5}
                            borderBottomWidth="1px"
                            borderColor="gray.200"
                            bg="white"
                        >
                            <HStack justify="space-between" w="full">
                                <VStack align="start" gap={1}>
                                    <Drawer.Title>
                                        <Text fontSize="xl" fontWeight="700" color="gray.900" letterSpacing="-0.02em">
                                            {selectedCultivar?.name}
                                        </Text>
                                    </Drawer.Title>
                                    <Text fontSize="sm" color="gray.500" fontWeight="500">
                                        Detalhes completos do cultivar
                                    </Text>
                                </VStack>
                                <CloseButton
                                    size="md"
                                    borderRadius="full"
                                    _hover={{ bg: 'gray.100' }}
                                    onClick={() => onOpenChange(false)}
                                />
                            </HStack>
                        </Drawer.Header>
                        <Drawer.Body p={0} bg="white" overflowY="auto">
                            {/* Only render body content after drawer animation starts */}
                            {details && shouldRender && (
                                <Stack gap={0} maxW="1200px" mx="auto">
                                    {/* Performance Indicators Section */}
                                    <Box p={6}>
                                        <SectionHeader>
                                            Indicadores de Desempenho
                                        </SectionHeader>
                                        <Stack gap={5}>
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

                                    <Separator />

                                    {/* Technical Specifications Section */}
                                    <Box p={6}>
                                        <SectionHeader>
                                            Especificações Técnicas
                                        </SectionHeader>
                                        <Grid
                                            templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)' }}
                                            gap={6}
                                            divideX={{ md: '1px' }}
                                            divideColor={{ md: 'gray.200' }}
                                        >
                                            <Stack gap={0} divideY="1px" divideColor="gray.100">
                                                <DetailRow
                                                    label="Forma de Crescimento"
                                                    value={details.growthForm}
                                                />
                                                <DetailRow
                                                    label="Utilização"
                                                    value={details.usage}
                                                />
                                                <DetailRow
                                                    label="Ciclo Vegetativo"
                                                    value={details.growthCycle}
                                                />
                                                <DetailRow
                                                    label="Altura"
                                                    value={`${details.height.minCm} a ${details.height.maxCm} cm`}
                                                />
                                                <DetailRow
                                                    label="Precipitação pluviométrica"
                                                    value={`Acima de ${details.rainfallRequirement.minMmPerYear} mm/ano`}
                                                />
                                                <DetailRow
                                                    label="Teor de proteína (MS)"
                                                    value={`${details.dryMatterProtein.minPercent} a ${details.dryMatterProtein.maxPercent}%`}
                                                />
                                                <DetailRow
                                                    label="Profundidade de semeadura"
                                                    value={`${details.sowingDepth.minCm} a ${details.sowingDepth.maxCm} cm`}
                                                />
                                                <DetailRow
                                                    label="Produção de forragem"
                                                    value={`${details.forageProduction.minTonMsHaYear} a ${details.forageProduction.maxTonMsHaYear} ton MS/ha/ano`}
                                                />
                                            </Stack>
                                        </Grid>
                                    </Box>
                                </Stack>
                            )}
                        </Drawer.Body>
                        <Drawer.Footer
                            px={5}
                            py={3}
                            pb="calc(env(safe-area-inset-bottom) + 0.75rem)"
                            borderTopWidth="1px"
                            borderColor="gray.200"
                            bg="white"
                        >
                            <Button
                                onClick={() => onOpenChange(false)}
                                width="full"
                                size="md"
                                color="danger"
                                variant="ghost"
                                fontWeight="600"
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
