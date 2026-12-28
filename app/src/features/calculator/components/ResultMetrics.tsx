import { Box, Stack, Text } from '@chakra-ui/react'
import { MetricRow } from '@/components/common'
import { type Result, NumericField } from '@/features/calculator'
import { useLanguage } from '@/i18n'
import { formatCountValue, formatCurrency, formatMass } from '@/utils/formatting'
import { parseCalculatedNumber } from '@/utils/numbers'
import type { computeAreaResult } from '../utils/areaResult'

const EMPTY_VALUE = '—'

interface ResultMetricsProps {
    isThrow: boolean
    /** Sem resultado, as mesmas linhas mostram um traço. */
    result?: Result
    areaInput: string
    onAreaChange: (value: string) => void
    areaResult?: ReturnType<typeof computeAreaResult>
}

/** As linhas do resultado. O painel vazio do desktop usa as mesmas, para calcular só trocar os números. */
export function ResultMetrics({ isThrow, result, areaInput, onAreaChange, areaResult }: ResultMetricsProps) {
    const { t, locale, language } = useLanguage()
    const unit = isThrow ? t('calculator.unitM2') : t('calculator.unitLinearM')
    const count = (value?: string) => (value === undefined ? EMPTY_VALUE : formatCountValue(parseCalculatedNumber(value), locale))

    return (
        <>
            {/* Sementes puras viáveis por unidade é a base do argumento da comparação: uma métrica
                de destaque por tela. */}
            <MetricRow
                label={t('calculator.pureSeedsPerUnit', { unit })}
                value={count(isThrow ? result?.pureAndViableSeedsPerM2 : result?.pureAndViableSeedsPerLinearM)}
                emphasis
            />
            <MetricRow
                label={t('calculator.establishedPlantsPerUnit', { unit })}
                value={count(isThrow ? result?.establishedPlantsPerM2 : result?.establishedPlantsPerLinearM)}
            />
            <Box pt={3} borderTop="1px solid" borderColor="border">
                <MetricRow
                    label={t('calculator.totalInvestmentPerHa')}
                    value={result ? formatCurrency(parseCalculatedNumber(result.investmentPerHectare), language) : EMPTY_VALUE}
                />
            </Box>

            <Box pt={3} borderTop="1px solid" borderColor="border">
                <Text textStyle="label" color="muted" mb={3}>
                    {t('calculator.calculateForArea')}
                </Text>
                <Box mb={3}>
                    <NumericField
                        label={t('calculator.areaLabel')}
                        placeholder={t('calculator.valuePlaceholder')}
                        value={areaInput}
                        onChange={onAreaChange}
                        unit="ha"
                        onEnter="blur"
                    />
                </Box>

                {areaResult && (
                    <Stack gap={2}>
                        <MetricRow
                            label={t('calculator.totalSeeds')}
                            value={formatMass(areaResult.totalSeeds, locale)}
                            unit="kg"
                        />
                        <MetricRow
                            label={t('calculator.totalInvestment')}
                            value={formatCurrency(areaResult.totalInvestment, language)}
                        />
                    </Stack>
                )}
            </Box>
        </>
    )
}
