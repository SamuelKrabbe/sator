import { Box, Stack, Card, Text } from '@chakra-ui/react'
import type { FormState, Result } from '@/types/index'

interface SPVResultDisplayProps {
    result: Result;
    method: FormState['plantationMethod'];
}

export default function SPVResultDisplay({ result, method }: SPVResultDisplayProps) {
    const isThrow = method === 'throw'
    const unit = isThrow ? 'm²' : 'm linear'

    return (
        <Card.Root
            mt={6}
            borderRadius="xl"
            overflow="hidden"
        >
            <Box bg="pasture.50" px={4} py={3} borderBottom="1px solid" borderColor="pasture.100">
                <Text fontSize="sm" fontWeight="semibold" color="pasture.800">
                    Resultados da Análise
                </Text>
            </Box>

            <Card.Body bg="white" p={4}>
                <Stack gap={3}>
                    <SPVResultRow
                        label={`Sementes Puras Viáveis / ${unit}`}
                        value={
                            isThrow
                                ? result.pureAndViableSeedsPerM2
                                : result.pureAndViableSeedsPerLinearM
                        }
                        icon="🌱"
                    />
                    <SPVResultRow
                        label={`Plantas Estabelecidas / ${unit}`}
                        value={
                            isThrow
                                ? result.establishedPlantsPerM2
                                : result.establishedPlantsPerLinearM
                        }
                        icon="🌿"
                    />
                    <Box
                        mt={1}
                        pt={3}
                        borderTop="1px solid"
                        borderColor="pasture.100"
                    >
                        <SPVResultRow
                            label="Investimento Total / ha"
                            value={`R$ ${result.investmentPerHectare.toLocaleString('pt-BR', {
                                minimumFractionDigits: 2,
                            })}`}
                            isTotal
                            icon="💰"
                        />
                    </Box>
                </Stack>
            </Card.Body>
        </Card.Root>
    )
}

interface SPVResultRowProps {
    label: string;
    value: string | number;
    isTotal?: boolean;
    icon?: string;
}

function SPVResultRow({ label, value, isTotal = false, icon }: SPVResultRowProps) {
    return (
        <Stack
            direction="row"
            justify="space-between"
            alignItems="center"
            p={2}
            borderRadius="lg"
            bg="white" // {isTotal ? "pasture.50" : "white"}
            transition="all 0.2s"
            _hover={{ bg: isTotal ? "pasture.100" : "gray.100" }}
        >
            <Stack direction="row" alignItems="center" gap={1.5}>
                {icon && <Text fontSize="md">{icon}</Text>}
                <Text
                    fontSize="xs"
                    fontWeight="medium"
                    color={isTotal ? "pasture.800" : "gray.700"}
                >
                    {label}
                </Text>
            </Stack>
            <Text
                fontWeight="bold"
                fontSize={isTotal ? 'md' : 'sm'}
                color={isTotal ? "pasture.600" : "pasture.700"}
            >
                {value}
            </Text>
        </Stack>
    )
}
