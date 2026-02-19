import { Box, Button, Input, Stack, Card, Text, Grid } from '@chakra-ui/react'
import { FormSelect } from '@/components/FormSelect'
import { cultivarOptions } from '@/data/cultivars'
import { useSPVCalculator } from '@/hooks/useSPVCalculator'
import type { FormState, Result } from '@/types/index'
import NumericFields from '@/components/NumericFields'
import SPVResultDisplay from '@/components/SPVResult'
import { useRef, useEffect } from 'react'
import { toaster } from '@/components/ui/toaster'
import { isFormValid } from '@/utils/spvCalculations'

type SPVCalculatorProps = {
    onResultChange: (result: Result | null) => void
    onFormStateChange: (formState: FormState | null) => void
}

export default function SPVCalculator({ onResultChange, onFormStateChange }: SPVCalculatorProps) {
    const { form, result, setForm, setResult, calculate, isInline } = useSPVCalculator()

    const resultRef = useRef<HTMLDivElement | null>(null)
    // useEffect(() => {
    //     if (result) {
    //         setTimeout(() => {
    //             resultRef.current?.scrollIntoView({
    //                 behavior: 'smooth',
    //                 block: 'center'
    //             })
    //         }, 150)
    //     }
    // }, [result])

    const handleChange = (key: keyof FormState, value: string) => {
        setForm(prev => ({ ...prev, [key]: value }));
        setResult(null);
        onFormStateChange(form)
        onResultChange(null)
    };

    function handleCalculate() {
        if (!isFormValid(form)) {
            toaster.create({
                title: "Preencha todos os campos para calcular o resultado.",
                type: "warning",
                duration: 2000,
                closable: true,
            })
            return
        }

        const newResult = calculate() ?? null
        onResultChange(newResult)
        onFormStateChange(form)

        setTimeout(() => {
            if (newResult) {
                resultRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center'
                })
            }
        }, 150)
    }

    return (
        <Grid
            templateColumns={{ base: '1fr', xl: '500px 500px' }}
            gap={{ base: 0, xl: 6 }}
            alignItems="start"
            maxWidth={{ xl: '1100px' }}
            mx={{ xl: 'auto' }}
        >
            <Box>
                <Card.Root
                    borderRadius="xl"
                    overflow="hidden"
                    bg="white"
                >
                    <Card.Body p={4}>
                        <Stack gap={3}>
                            <FormSelect
                                label="Cultivar"
                                value={form.cultivarName}
                                options={cultivarOptions}
                                onChange={(v) => handleChange('cultivarName', v)}
                            />
                            <FormSelect
                                label="Padrão (Tratamento)"
                                value={form.cultivarLine}
                                options={[
                                    { label: 'Podium', value: 'podium' },
                                    { label: 'Golden', value: 'golden' },
                                ]}
                                onChange={(v) => handleChange('cultivarLine', v)}
                            />
                            <FormSelect
                                label="Método de Plantio"
                                value={form.plantationMethod}
                                options={[
                                    { label: 'À lanço', value: 'throw' },
                                    { label: 'Em linha', value: 'inline' },
                                ]}
                                onChange={(v) => handleChange('plantationMethod', v)}
                            />
                            {isInline && (
                                <Box>
                                    <Text fontSize="xs" fontWeight="medium" color="gray.700" mb={1.5}>
                                        Espaçamento entre linhas
                                    </Text>
                                    <Input
                                        inputMode="decimal"
                                        placeholder="cm"
                                        value={form.plantationLineSpacing}
                                        onChange={e => {
                                            const value = e.target.value;
                                            if (value === '' || /^\d*[,.]?\d*$/.test(value)) {
                                                handleChange('plantationLineSpacing', value);
                                            }
                                        }}
                                        size="sm"
                                        borderColor="pasture.200"
                                        color="text"
                                        _focus={{
                                            borderColor: "pasture.500",
                                            boxShadow: "0 0 0 1px var(--chakra-colors-pasture-500)"
                                        }}
                                    />
                                </Box>
                            )}

                            <NumericFields form={form} onUpdate={handleChange} />

                            <Button
                                size="md"
                                width="full"
                                bg="pasture.600"
                                color="white"
                                fontWeight="semibold"
                                borderRadius="lg"
                                _hover={{ bg: 'pasture.700' }}
                                _active={{ bg: 'pasture.800' }}
                                onClick={handleCalculate}
                                mt={2}
                            >
                                Calcular Resultados
                            </Button>
                        </Stack>
                    </Card.Body>
                </Card.Root>
            </Box>

            <Box ref={resultRef} display={{ base: result ? 'block' : 'none', xl: result ? 'block' : 'none' }}>
                {result && form && (
                    <SPVResultDisplay
                        result={result}
                        method={form.plantationMethod}
                    />
                )}
            </Box>
        </Grid>
    )
}
