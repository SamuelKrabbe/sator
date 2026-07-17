import { Box, Stack, Card, Text, Input } from '@chakra-ui/react'
import { lazy, Suspense, useState } from 'react'
import { formatCurrency } from '@/utils/formatting'
import { parseNumber } from '@/utils/numbers'
import { APP_LOCALE } from '@/i18n/locale'
import { 
  type AreaResult, 
  type FormState, 
  type Result 
} from '@/features/calculator'

const GeneratePdfDialog = lazy(() => 
  import("@/features/calculator")
  .then(module => ({ default: module.GeneratePdfDialog }))
);

interface SPVResultDisplayProps {
    result: Result;
    formState: FormState;
    weightPerHectare: string;
}

export function SPVResult({ result, formState, weightPerHectare }: SPVResultDisplayProps) {
    const isThrow = formState.plantationMethod === 'throw'
    const unit = isThrow ? 'm²' : 'm linear'
    const [areaInput, setAreaInput] = useState('')

    const investmentPerHaRaw = parseNumber(result.investmentPerHectare)
    const areaHa = parseNumber(areaInput)
    const validArea = !isNaN(areaHa) && areaHa > 0

    const currentAreaResult: AreaResult | null = validArea ? {
        areaHa,
        totalSeeds: Math.round(areaHa * parseNumber(weightPerHectare)),
        totalInvestment: areaHa * investmentPerHaRaw,
    } : null

    const handleAreaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value
        if (value === '' || /^\d*[,.]?\d*$/.test(value)) {
            setAreaInput(value)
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
            {/* Added flex properties here to properly align title and PDF button */}
            <Box 
                bg="pasture.50" 
                px={4} 
                py={3} 
                borderBottom="1px solid" 
                borderColor="pasture.100"
                display="flex"
                alignItems="center"
                justifyContent="space-between"
            >
                <Text fontSize="md" fontWeight="semibold" color="pasture.800">
                    Resultados da Análise
                </Text>

                <Suspense fallback={null}>
                  <GeneratePdfDialog
                      spvResult={result}
                      spvFormState={formState}
                      spvAreaResult={currentAreaResult}
                  />
                </Suspense>
            </Box>
            
            <Card.Body bg="white" p={4}>
                <Stack gap={3}>
                    <SPVResultRow
                        label={`Sementes Puras Viáveis / ${unit}`}
                        value={isThrow ? result.pureAndViableSeedsPerM2 : result.pureAndViableSeedsPerLinearM}
                    />
                    <SPVResultRow
                        label={`Plantas Estabelecidas / ${unit}`}
                        value={isThrow ? result.establishedPlantsPerM2 : result.establishedPlantsPerLinearM}
                    />
                    <Box mt={1} pt={3} borderTop="1px solid" borderColor="pasture.100">
                        <SPVResultRow
                            label="Investimento Total / ha"
                            value={formatCurrency(result.investmentPerHectare)}
                            isTotal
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

                        {currentAreaResult && (
                            <Stack gap={2}>
                                <SPVResultRow
                                    label="Sementes totais"
                                    value={currentAreaResult.totalSeeds.toLocaleString(APP_LOCALE, { maximumFractionDigits: 0 })}
                                    unit="Kg"
                                    isTotal
                                    bg="pasture.50"
                                />
                                <SPVResultRow
                                    label="Investimento total"
                                    value={formatCurrency(currentAreaResult.totalInvestment)}
                                    isTotal
                                    bg="pasture.50"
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
