import { Box, Button, Input, Stack, Card, Text, Grid } from '@chakra-ui/react'
import { useRef } from 'react'
import { FormSelect } from '@/components/common'
import { toaster } from '@/components/ui'
import { useCultivars } from '@/features/cultivars'
import { formatValue } from '@/utils/formatting'
import { useLanguage } from '@/i18n'
import {
  type FormState,
  NumericField,
  NumericFields,
  SPVResult,
  getPMS,
  isFormValid,
  useSPVCalculator,
  validatePositive
} from '@/features/calculator'

export function SPVCalculator() {
    const { t, locale } = useLanguage();
    const { form, result, setForm, setResult, calculate, isInline } = useSPVCalculator();
    const { cultivarOptions, cultivars } = useCultivars();
    const resultRef = useRef<HTMLDivElement | null>(null)

    const isCustomStandard = form.cultivarStandard === 'other'
    const selectedCultivar = cultivars.find(c => c.name === form.cultivarName)
    const knownStandardPMS = !isCustomStandard && selectedCultivar
        ? formatValue(getPMS(selectedCultivar, form), locale, ' g')
        : '-'

    const handleChange = (key: keyof FormState, value: string) => {
        const nextForm = { ...form, [key]: value }
        setForm(nextForm)
        setResult(null)
    }

    const handleStandardChange = (value: string) => {
        const nextForm: FormState = {
            ...form,
            cultivarStandard: value as FormState['cultivarStandard'],
            customPMS: value === 'other' ? (form.customPMS ?? '') : null,
        }
        setForm(nextForm)
        setResult(null)
    }

    function handleCalculate(e?: React.SyntheticEvent) {
        if (e) e.preventDefault();

        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }

        if (!isFormValid(form)) {
            toaster.create({
                title: t('calculator.fillAllFieldsToast'),
                type: "error",
                duration: 4000,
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
            templateColumns={{ base: '1fr', lg: result ? 'minmax(0,1fr) minmax(340px,420px)' : '1fr' }}
            gap={{ base: 0, lg: 6 }}
            alignItems="start"
            maxWidth={{ lg: result ? '900px' : '560px', xl: result ? '1100px' : '560px', '2xl': result ? '1280px' : '560px' }}
            mx={{ lg: 'auto' }}
        >
            <Box>
                <Card.Root borderRadius="xl" overflow="hidden" bg="surface">
                    <Card.Body p={4}>
                        <Stack as="form" onSubmit={handleCalculate} gap={3}>
                            <FormSelect
                                label={t('calculator.cultivarLabel')}
                                value={form.cultivarName}
                                options={cultivarOptions}
                                onChange={(v) => handleChange('cultivarName', v)}
                            />
                            <FormSelect
                                label={t('calculator.standardLabel')}
                                value={form.cultivarStandard}
                                options={[
                                    { label: 'Podium', value: 'podium' },
                                    { label: 'Golden', value: 'golden' },
                                    { label: t('calculator.standardOther'), value: 'other' },
                                ]}
                                onChange={handleStandardChange}
                            />

                            {isCustomStandard ? (
                                <NumericField
                                    testId="custom-pms-input"
                                    label={t('calculator.pmsLabel')}
                                    placeholder={t('calculator.valuePlaceholder')}
                                    value={form.customPMS ?? ''}
                                    onChange={(value) => handleChange('customPMS', value)}
                                    validate={validatePositive}
                                    unit="g"
                                />
                            ) : (
                                <Box>
                                    <Text fontSize="xs" fontWeight="medium" color="text" mb={1.5}>
                                        {t('calculator.pmsLabel')}
                                    </Text>
                                    <Input
                                        data-testid="known-pms-input"
                                        readOnly
                                        value={knownStandardPMS}
                                        size="sm"
                                        px={2}
                                        borderColor="border"
                                        color="muted"
                                        bg="border"
                                    />
                                </Box>
                            )}

                            <FormSelect
                                label={t('calculator.methodLabel')}
                                value={form.plantationMethod}
                                options={[
                                    { label: t('calculator.methodThrow'), value: 'throw' },
                                    { label: t('calculator.methodInline'), value: 'inline' },
                                ]}
                                onChange={(v) => handleChange('plantationMethod', v)}
                            />

                            {isInline && (
                                <NumericField
                                    testId="line-spacing-input"
                                    label={t('calculator.lineSpacingLabel')}
                                    placeholder={t('calculator.valuePlaceholder')}
                                    value={form.plantationLineSpacing}
                                    onChange={(value) => handleChange('plantationLineSpacing', value)}
                                    validate={validatePositive}
                                    unit="cm"
                                />
                            )}

                            <NumericFields form={form} onUpdate={handleChange} />

                            <Button
                                type="submit"
                                size="md"
                                width="full"
                                bg={{ _light: "pasture.600", _dark: "pasture.400" }}
                                color={{ _light: "white", _dark: "gray.900" }}
                                fontWeight="semibold"
                                borderRadius="lg"
                                _hover={{ bg: { _light: "pasture.700", _dark: "pasture.300" } }}
                                _active={{ bg: { _light: "pasture.800", _dark: "pasture.500" } }}
                                mt={2}
                            >
                                {t('calculator.calculateButton')}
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
