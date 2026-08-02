import { Card, CloseButton, HStack, Stack, Text } from '@chakra-ui/react'
import { formatCurrency } from '@/utils/formatting'
import { useLanguage } from '@/i18n'
import type { ComparisonEntry } from '@/features/calculator'

interface ComparisonCardProps {
    entry: ComparisonEntry;
    onRemove: (id: string) => void;
}

export function ComparisonCard({ entry, onRemove }: ComparisonCardProps) {
    const { t, language } = useLanguage()
    const isThrow = entry.form.plantationMethod === 'throw'
    const unit = isThrow ? t('calculator.unitM2') : t('calculator.unitLinearM')
    const seedsPerUnit = isThrow
        ? entry.result.pureAndViableSeedsPerM2
        : entry.result.pureAndViableSeedsPerLinearM

    return (
        <Card.Root borderRadius="xl" overflow="hidden" bg="surface">
            <Card.Body p={4}>
                <HStack justify="space-between" align="start" mb={2}>
                    <Stack gap={0}>
                        <Text fontSize="sm" fontWeight="semibold" color="text" translate="no">
                            {entry.cultivarName}
                        </Text>
                        <Text fontSize="xs" color="muted">
                            {t('comparison.standardLabel')}: {entry.standardName || t('calculator.standardOther')}
                        </Text>
                    </Stack>
                    <CloseButton
                        size="sm"
                        aria-label={t('comparison.removeLabel')}
                        onClick={() => onRemove(entry.id)}
                    />
                </HStack>

                <Stack gap={1}>
                    <CardRow label={t('calculator.pmsLabel')} value={entry.result.pms} />
                    <CardRow
                        label={t('calculator.pureSeedsPerUnit', { unit })}
                        value={seedsPerUnit}
                    />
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
                        value={formatCurrency(entry.result.investmentPerHectare, language)}
                    />
                </Stack>
            </Card.Body>
        </Card.Root>
    )
}

function CardRow({ label, value }: { label: string; value: string }) {
    return (
        <HStack justify="space-between" gap={4}>
            <Text fontSize="xs" color="muted">{label}</Text>
            <Text fontSize="xs" fontWeight="medium" color="text">{value}</Text>
        </HStack>
    )
}
