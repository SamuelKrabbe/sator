import { Box, Stack, Card, Text, Input } from '@chakra-ui/react'
import { lazy, Suspense, useState } from 'react'
import { formatCurrency } from '@/utils/formatting'
import { parseNumber, sanitizeNumericInputChars } from '@/utils/numbers'
import { focusAndScrollIntoView } from '@/utils/dom'
import { useLanguage } from '@/i18n'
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
    const { t, locale, language } = useLanguage()
    const isThrow = formState.plantationMethod === 'throw'
    const unit = isThrow ? t('calculator.unitM2') : t('calculator.unitLinearM')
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
        setAreaInput(sanitizeNumericInputChars(e.target.value))
    }

    const handleAreaKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
        }
    }

    return (
        <Card.Root
            mt={{ base: 6, lg: 0 }}
            borderRadius="xl"
            overflow="hidden"
            height={{ lg: 'fit-content' }}
            position={{ lg: 'sticky' }}
            top={{ lg: 4 }}
        >
            {/* Added flex properties here to properly align title and PDF button */}
            <Box
                bg={{ _light: "pasture.50", _dark: "pasture.900" }}
                px={4}
                py={3}
                borderBottom="1px solid"
                borderColor={{ _light: "pasture.100", _dark: "pasture.700" }}
                display="flex"
                alignItems="center"
                justifyContent="space-between"
            >
                <Text fontSize="md" fontWeight="semibold" color={{ _light: "pasture.800", _dark: "pasture.200" }}>
                    {t('calculator.resultsTitle')}
                </Text>

                <Suspense fallback={null}>
                  <GeneratePdfDialog
                      spvResult={result}
                      spvFormState={formState}
                      spvAreaResult={currentAreaResult}
                  />
                </Suspense>
            </Box>
            
            <Card.Body bg="surface" p={4}>
                <Stack gap={3}>
                    <SPVResultRow
                        label={t('calculator.pureSeedsPerUnit', { unit })}
                        value={isThrow ? result.pureAndViableSeedsPerM2 : result.pureAndViableSeedsPerLinearM}
                    />
                    <SPVResultRow
                        label={t('calculator.establishedPlantsPerUnit', { unit })}
                        value={isThrow ? result.establishedPlantsPerM2 : result.establishedPlantsPerLinearM}
                    />
                    <Box mt={1} pt={3} borderTop="1px solid" borderColor={{ _light: "pasture.100", _dark: "pasture.700" }}>
                        <SPVResultRow
                            label={t('calculator.totalInvestmentPerHa')}
                            value={formatCurrency(result.investmentPerHectare, language)}
                            isTotal
                        />
                    </Box>

                    {/* Area-specific calculation */}
                    <Box mt={1} p={3} borderRadius="lg" bg={{ _light: "pasture.50", _dark: "pasture.900" }}>
                        <Text fontSize="xs" fontWeight="semibold" color="muted" mb={3} textTransform="uppercase" letterSpacing="wide">
                            {t('calculator.calculateForArea')}
                        </Text>
                        <Box mb={3}>
                            <Text fontSize="xs" fontWeight="medium" color="text" mb={1.5}>
                                {t('calculator.areaLabel')}
                            </Text>
                            <Input
                                inputMode="decimal"
                                placeholder={t('calculator.valuePlaceholder')}
                                enterKeyHint="done"
                                value={areaInput}
                                onChange={handleAreaChange}
                                onKeyDown={handleAreaKeyDown}
                                onFocus={(e) => focusAndScrollIntoView(e.currentTarget)}
                                size="sm"
                                px={2}
                                borderColor="border"
                                color="text"
                                _focus={{
                                    borderColor: { _light: "pasture.500", _dark: "pasture.400" },
                                    boxShadow: { _light: "0 0 0 1px var(--chakra-colors-pasture-500)", _dark: "0 0 0 1px var(--chakra-colors-pasture-400)" },
                                }}
                            />
                        </Box>

                        {currentAreaResult && (
                            <Stack gap={2}>
                                <SPVResultRow
                                    label={t('calculator.totalSeeds')}
                                    value={currentAreaResult.totalSeeds.toLocaleString(locale, { maximumFractionDigits: 0 })}
                                    unit="Kg"
                                    isTotal
                                    bg={{ _light: "pasture.50", _dark: "pasture.900" }}
                                />
                                <SPVResultRow
                                    label={t('calculator.totalInvestment')}
                                    value={formatCurrency(currentAreaResult.totalInvestment, language)}
                                    isTotal
                                    bg={{ _light: "pasture.50", _dark: "pasture.900" }}
                                />
                            </Stack>
                        )}
                    </Box>

                    <Box mt={1} pt={3} borderTop="1px solid" borderColor={{ _light: "pasture.100", _dark: "pasture.700" }}>
                        <Suspense fallback={null}>
                            <GeneratePdfDialog
                                variant="full"
                                spvResult={result}
                                spvFormState={formState}
                                spvAreaResult={currentAreaResult}
                            />
                        </Suspense>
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
    bg?: string | { _light: string; _dark: string };
}

function SPVResultRow({ label, value, unit = "", isTotal = false, icon, bg = "surface" }: SPVResultRowProps) {
    return (
        <Stack
            direction="row"
            justify="space-between"
            alignItems="center"
            p={2}
            borderRadius="lg"
            bg={bg}
            transition="all 0.2s"
            _hover={{ bg: isTotal ? { _light: "pasture.100", _dark: "pasture.800" } : "border" }}
        >
            <Stack direction="row" alignItems="center" gap={1.5}>
                {icon && <Text fontSize="md">{icon}</Text>}
                <Text fontSize="sm" fontWeight="medium" color={isTotal ? { _light: "pasture.800", _dark: "pasture.200" } : "text"}>
                    {label}
                </Text>
            </Stack>
            <Text fontWeight="bold" fontSize="md" color={isTotal ? { _light: "pasture.600", _dark: "pasture.400" } : { _light: "pasture.700", _dark: "pasture.300" }}>
                {value} {unit}
            </Text>
        </Stack>
    )
}
