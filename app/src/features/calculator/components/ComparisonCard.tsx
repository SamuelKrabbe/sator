import { Button, Card, CloseButton, HStack, Stack, Text } from '@chakra-ui/react'
import { MdEdit } from 'react-icons/md'
import { formatCountValue, formatCurrency, formatValue } from '@/utils/formatting'
import { parseCalculatedNumber } from '@/utils/numbers'
import { useLanguage } from '@/i18n'
import { MetricRow } from '@/components/common'
import type { ComparisonEntry } from '@/features/calculator'

interface ComparisonCardProps {
    entry: ComparisonEntry;
    onRemove: (id: string) => void;
    onEdit: (id: string) => void;
    /** Largest seed figure across the sibling cards, so all of them round alike. */
    countScale?: number;
}

export function ComparisonCard({ entry, onRemove, onEdit, countScale }: ComparisonCardProps) {
    const { t, language, locale } = useLanguage()
    const isThrow = entry.form.plantationMethod === 'throw'
    const unit = isThrow ? t('calculator.unitM2') : t('calculator.unitLinearM')
    const seedsPerUnit = isThrow
        ? entry.result.pureAndViableSeedsPerM2
        : entry.result.pureAndViableSeedsPerLinearM

    return (
        <Card.Root borderRadius="surface" overflow="hidden" bg="surface">
            <Card.Body p={4}>
                <HStack justify="space-between" align="start" mb={2}>
                    <Stack gap={0}>
                        <Text textStyle="cardTitle" color="text" translate="no">
                            {entry.cultivarName}
                        </Text>
                        <Text textStyle="bodySm" color="muted">
                            {t('comparison.standardLabel')}: {entry.standardName || t('calculator.standardOther')}
                        </Text>
                    </Stack>
                    <HStack gap={1}>
                        <Button variant="ghost" size="sm" onClick={() => onEdit(entry.id)}>
                            <MdEdit />
                            {t('comparison.editButton')}
                        </Button>
                        <CloseButton
                            size="sm"
                            aria-label={t('comparison.removeLabel')}
                            onClick={() => onRemove(entry.id)}
                        />
                    </HStack>
                </HStack>

                <Stack gap={1}>
                    <CardRow label={t('calculator.pmsLabel')} value={entry.result.pms} />
                    <CardRow
                        label={t('calculator.pureSeedsPerUnit', { unit })}
                        value={formatCountValue(parseCalculatedNumber(seedsPerUnit), locale, countScale)}
                    />
                    {entry.form.quantityMode === 'target' && (
                        <CardRow
                            label={t('pdf.target')}
                            value={t('calculator.targetValue', { value: formatValue(entry.form.plantTarget, locale, language), unit })}
                        />
                    )}
                    <CardRow
                        label={t('calculator.weightPerHectareLabel')}
                        value={entry.form.weightPerHectare}
                    />
                    <CardRow
                        label={t('pdf.pricePerKg')}
                        value={formatCurrency(entry.form.pricePerKg, language)}
                    />
                    {!isThrow && (
                        <CardRow
                            label={t('pdf.lineSpacing')}
                            value={entry.form.plantationLineSpacing}
                        />
                    )}
                    <CardRow
                        label={t('calculator.totalInvestmentPerHa')}
                        value={formatCurrency(parseCalculatedNumber(entry.result.investmentPerHectare), language)}
                    />
                </Stack>
            </Card.Body>
        </Card.Root>
    )
}

function CardRow({ label, value }: { label: string; value: string }) {
    return <MetricRow label={label} value={value} />
}
