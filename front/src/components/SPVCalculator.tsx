import { Box, Button, Input, Stack, Card, Text } from '@chakra-ui/react'
import { FormSelect } from '@/components/FormSelect'
import { cultivarOptions } from '@/data/cultivars'
import { useSPVCalculator } from '@/hooks/useSPVCalculator'
import type { FormState, Result } from '@/types/index'
import NumericFields from '@/components/NumericFields'

type SPVCalculatorProps = {
    onResultChange: (result: Result | null) => void
    onFormStateChange: (formState: FormState | null) => void
}

export default function SPVCalculator({ onResultChange, onFormStateChange }: SPVCalculatorProps) {
    const { form, handleChange, calculate, isInline } = useSPVCalculator();

    function handleCalculate() {
        const newResult = calculate() ?? null;
        onResultChange(newResult);
        onFormStateChange(form);
    }

    return (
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
                                    type='number'
                                    placeholder="cm"
                                    value={form.plantationLineSpacing}
                                    onChange={(e) =>
                                        handleChange('plantationLineSpacing', e.target.value)
                                    }
                                    size="sm"
                                    borderColor="pasture.200"
                                    color="text"
                                    _focus={{ borderColor: "pasture.500", boxShadow: "0 0 0 1px var(--chakra-colors-pasture-500)" }}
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
    )
}

