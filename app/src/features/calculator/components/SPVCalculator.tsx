import { Box, Button, Input, Stack, Card, Text, Grid } from '@chakra-ui/react'
import { useRef } from 'react'
import { FormSelect } from '@/components/common'
import { toaster } from '@/components/ui'
import { useCultivars } from '@/features/cultivars'
import { 
  type FormState,
  NumericFields,
  SPVResult,
  isFormValid,
  useSPVCalculator 
} from '@/features/calculator'

export function SPVCalculator() {
    const { form, result, setForm, setResult, calculate, isInline } = useSPVCalculator();
    const { cultivarOptions } = useCultivars();
    const resultRef = useRef<HTMLDivElement | null>(null)

    const isCustomLine = form.cultivarLine === 'other'

    const handleChange = (key: keyof FormState, value: string) => {
        const nextForm = { ...form, [key]: value }
        setForm(nextForm)
        setResult(null)
    }

    const handleLineChange = (value: string) => {
        const nextForm: FormState = {
            ...form,
            cultivarLine: value as FormState['cultivarLine'],
            customPMS: value === 'other' ? (form.customPMS ?? '') : null,
        }
        setForm(nextForm)
        setResult(null)
    }

    const handleCustomInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const formElement = e.currentTarget.form;
            if (formElement) {
                const focusableElements = Array.from(
                    formElement.querySelectorAll('input:not([disabled]), select:not([disabled]), button[type="submit"]')
                ) as HTMLElement[];
                const currentIndex = focusableElements.indexOf(e.currentTarget);
                if (currentIndex > -1 && focusableElements[currentIndex + 1]) {
                    focusableElements[currentIndex + 1].focus();
                }
            }
        }
    };

    function handleCalculate(e?: React.SyntheticEvent<HTMLFormElement>) {
        if (e) e.preventDefault();

        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }

        if (!isFormValid(form)) {
            toaster.create({
                title: "Preencha todos os campos para calcular o resultado.",
                type: "error",
                duration: 3000,
                closable: true,
            })
            return
        }

        const newResult = calculate() ?? null

        setTimeout(() => {
            if (newResult) {
                resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
        }, 350)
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
                <Card.Root borderRadius="xl" overflow="hidden" bg="white">
                    <Card.Body p={4}>
                        <Stack as="form" onSubmit={handleCalculate} gap={3}>
                            <FormSelect
                                label="Cultivar"
                                value={form.cultivarName}
                                options={cultivarOptions}
                                onChange={(v) => handleChange('cultivarName', v)}
                            />
                            <FormSelect
                                label="Padrão (Linha)"
                                value={form.cultivarLine}
                                options={[
                                    { label: 'Podium', value: 'podium' },
                                    { label: 'Golden', value: 'golden' },
                                    { label: 'Outro', value: 'other' },
                                ]}
                                onChange={handleLineChange}
                            />

                            {isCustomLine && (
                                <Box>
                                    <Text fontSize="xs" fontWeight="medium" color="gray.700" mb={1.5}>
                                        PMS (g)
                                    </Text>
                                    <Input
                                        data-testid="custom-pms-input"
                                        inputMode="decimal"
                                        enterKeyHint="next"
                                        placeholder="Digite o valor"
                                        value={form.customPMS ?? ''}
                                        onKeyDown={handleCustomInputKeyDown}
                                        onChange={e => {
                                            const value = e.target.value
                                            if (value === '' || /^\d*[,.]?\d*$/.test(value)) {
                                                handleChange('customPMS', value)
                                            }
                                        }}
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
                            )}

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
                                        Espaçamento entre linhas (cm)
                                    </Text>
                                    <Input
                                        data-testid="line-spacing-input"
                                        inputMode="decimal"
                                        enterKeyHint="next"
                                        placeholder="Digite o valor"
                                        value={form.plantationLineSpacing}
                                        onKeyDown={handleCustomInputKeyDown}
                                        onChange={e => {
                                            const value = e.target.value
                                            if (value === '' || /^\d*[,.]?\d*$/.test(value)) {
                                                handleChange('plantationLineSpacing', value)
                                            }
                                        }}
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
                            )}

                            <NumericFields form={form} onUpdate={handleChange} />

                            <Button
                                type="submit"
                                size="md"
                                width="full"
                                bg="pasture.600"
                                color="white"
                                fontWeight="semibold"
                                borderRadius="lg"
                                _hover={{ bg: 'pasture.700' }}
                                _active={{ bg: 'pasture.800' }}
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
                    <SPVResult
                        result={result}
                        formState={form}
                        weightPerHectare={form.weightPerHectare}
                    />
                )}
            </Box>
        </Grid>
    )
}
