import { CloseButton, Flex, Stack, Text } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'
import type { ComparisonEntry } from '@/features/calculator'

interface ComparisonSubjectsProps {
    entries: ComparisonEntry[]
    onRemove: (id: string) => void
}

// No A/B letters: nothing below ever referred back to them — verdict, table
// and report all argue by cultivar name — so the label only stole width from
// the name on a phone.
export function ComparisonSubjects({ entries, onRemove }: ComparisonSubjectsProps) {
    const { t } = useLanguage()

    return (
        <Stack gap={2}>
            {entries.map((entry) => (
                <Flex
                    key={entry.id}
                    align="center"
                    justify="space-between"
                    gap={3}
                    px={3}
                    py={2}
                    borderRadius="control"
                    bg="surfaceContainer.low"
                >
                    <Flex align="baseline" gap={2} minW={0}>
                        <Text textStyle="body" color="text" truncate translate="no">
                            {entry.cultivarName}
                        </Text>
                        <Text textStyle="bodySm" color="muted" truncate>
                            {entry.standardName || t('calculator.standardOther')}
                        </Text>
                        {/* Two inline entries can differ only in row spacing, and that
                            is what makes their per-linear-metre rows differ. */}
                        {entry.form?.plantationMethod === 'inline' && entry.form?.plantationLineSpacing && (
                            <Text textStyle="bodySm" color="muted" flexShrink={0}>
                                {entry.form.plantationLineSpacing} cm
                            </Text>
                        )}
                    </Flex>
                    <CloseButton
                        size="sm"
                        aria-label={t('comparison.removeLabel')}
                        onClick={() => onRemove(entry.id)}
                    />
                </Flex>
            ))}
        </Stack>
    )
}
