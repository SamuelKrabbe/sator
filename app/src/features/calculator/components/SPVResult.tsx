import { Box, Stack, Card, Text, Input } from '@chakra-ui/react'
import { useState } from 'react'
import { formatCurrency } from '@/utils/formatting'
import { parseNumber } from '@/utils/numbers'
import { APP_LOCALE } from '@/i18n/locale'
import { 
  type AreaResult, 
  type FormState, 
  type Result 
} from '@/features/calculator'

interface SPVResultDisplayProps {
    result: Result;
    method: FormState['plantationMethod'];
    onAreaResultChange?: (areaResult: AreaResult | null) => void;
    weightPerHectare: string;
}

export function SPVResult({ result, method, onAreaResultChange, weightPerHectare }: SPVResultDisplayProps) {
    const isThrow = method === 'throw'
    const unit = isThrow ? 'm²' : 'm linear'
    const [areaInput, setAreaInput] = useState('')

    const investmentPerHaRaw = parseNumber(result.investmentPerHectare)

    const areaHa = parseNumber(areaInput)
    const validArea = !isNaN(areaHa) && areaHa > 0
    const totalSeedsKg = validArea ? areaHa * parseNumber(weightPerHectare) : null
    const totalInvestment = validArea ? areaHa * investmentPerHaRaw : null

    const handleAreaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value
        if (value === '' || /^\d*[,.]?\d*$/.test(value)) {
            setAreaInput(value)
            const ha = parseNumber(value)
            if (!isNaN(ha) && ha > 0) {
                onAreaResultChange?.({
                    areaHa: ha,
                    totalSeeds: Math.round(ha * parseNumber(weightPerHectare)),
                    totalInvestment: ha * investmentPerHaRaw,
                })
            } else {
                onAreaResultChange?.(null)
            }
        }
    }

    return (
        <Card.Root
            mt={{ base: 6, xl: 0 }}
            borderRadius="xl"
            overflow="hidden"
            height={{ xl: 'fit-content' }}
            position={{ xl: 'sticky' }}
            top={{ xl: 4 }}
        >
            <Box bg="pasture.50" px={4} py={3} borderBottom="1px solid" borderColor="pasture.100">
                <Text fontSize="md" fontWeight="semibold" color="pasture.800">
                    Resultados da Análise
                </Text>
            </Box>
            <Card.Body bg="white" p={4}>
                <Stack gap={3}>
                    <SPVResultRow
                        label={`Sementes Puras Viáveis / ${unit}`}
                        value={isThrow ? result.pureAndViableSeedsPerM2 : result.pureAndViableSeedsPerLinearM}
                    // icon="🌱"
                    />
                    <SPVResultRow
                        label={`Plantas Estabelecidas / ${unit}`}
                        value={isThrow ? result.establishedPlantsPerM2 : result.establishedPlantsPerLinearM}
                    // icon="🌿"
                    />
                    <Box mt={1} pt={3} borderTop="1px solid" borderColor="pasture.100">
                        <SPVResultRow
                            label="Investimento Total / ha"
                            value={formatCurrency(result.investmentPerHectare)}
                            isTotal
                        // icon="💵"
                        />
                    </Box>

                    {/* Area-specific calculation */}
                    <Box mt={1} p={3} borderRadius="lg" bg="pasture.50">
                        <Text fontSize="xs" fontWeight="semibold" color="gray.500" mb={3} textTransform="uppercase" letterSpacing="wide">
                            Calcular para uma área específica
                        </Text>
                        <Box mb={3}>
                            <Text fontSize="xs" fontWeight="medium" color="gray.700" mb={1.5}>
                                Área (ha)
                            </Text>
                            <Input
                                inputMode="decimal"
                                placeholder="Digite o valor"
                                value={areaInput}
                                onChange={handleAreaChange}
                                size="sm"
                                px={2}
                                borderColor="pasture.200"
                                color="text"
                                _focus={{
                                    borderColor: "pasture.500",
                                    boxShadow: "0 0 0 1px var(--chakra-colors-pasture-500)"
                                }}
                            />
                        </Box>

                        {validArea && totalSeedsKg !== null && totalInvestment !== null && (
                            <Stack gap={2}>
                                <SPVResultRow
                                    label="Sementes totais"
                                    value={totalSeedsKg.toLocaleString(APP_LOCALE, { maximumFractionDigits: 0 })}
                                    unit="Kg"
                                    isTotal
                                    bg="pasture.50"
                                // icon="🌾"
                                />
                                <SPVResultRow
                                    label="Investimento total"
                                    value={formatCurrency(totalInvestment)}
                                    isTotal
                                    bg="pasture.50"
                                // icon="💰"
                                />
                            </Stack>
                        )}
                    </Box>
                </Stack>
            </Card.Body>
        </Card.Root>
    )
}

interface SPVResultRowProps {
    label: string;
    value: string | number;
    unit?: string;
    isTotal?: boolean;
    icon?: string;
    bg?: string;
}

function SPVResultRow({ label, value, unit = "", isTotal = false, icon, bg = "white" }: SPVResultRowProps) {
    return (
        <Stack
            direction="row"
            justify="space-between"
            alignItems="center"
            p={2}
            borderRadius="lg"
            bg={bg}
            transition="all 0.2s"
            _hover={{ bg: isTotal ? "pasture.100" : "gray.100" }}
        >
            <Stack direction="row" alignItems="center" gap={1.5}>
                {icon && <Text fontSize="md">{icon}</Text>}
                <Text fontSize="sm" fontWeight="medium" color={isTotal ? "pasture.800" : "gray.700"}>
                    {label}
                </Text>
            </Stack>
            <Text fontWeight="bold" fontSize="md" color={isTotal ? "pasture.600" : "pasture.700"}>
                {value} {unit}
            </Text>
        </Stack>
    )
}
