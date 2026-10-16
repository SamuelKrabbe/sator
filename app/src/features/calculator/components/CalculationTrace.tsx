import { useMemo, useState } from 'react'
import { Box, Button, Flex, SimpleGrid, Stack, Text } from '@chakra-ui/react'
import { MdHelpOutline } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { BottomSheet } from '@/components/common'
import { buildCalculationTrace } from '../utils/calculationTrace'
import { SubjectChip } from './ComparisonSubjects'
import type { EntryLabel } from '../utils/entryLabel'
import type { ComparisonEntry } from '@/features/calculator'

interface CalculationTraceProps {
    entries: ComparisonEntry[]
    labels: Record<string, EntryLabel>
}

// The verdict is a sales argument, so the arithmetic behind it has to be
// checkable by hand. A sheet, not an inline disclosure: opened on the page it
// buried the argument it exists to defend.
export function CalculationTrace({ entries, labels }: CalculationTraceProps) {
    const { t, locale, language } = useLanguage()
    const [isOpen, setIsOpen] = useState(false)

    // Falls back to the bare name: a labels map that has not caught up with a
    // new pair must not blank the rule.
    const nameOf = (entry: ComparisonEntry) => labels[entry.id]?.short ?? entry.cultivarName

    const traces = useMemo(
        () => entries.map((entry) => buildCalculationTrace(entry, locale, language)),
        [entries, locale, language],
    )

    return (
        <>
            <Button
                variant="outline"
                size="sm"
                borderRadius="control"
                onClick={() => setIsOpen(true)}
            >
                <MdHelpOutline />
                {t('trace.title')}
            </Button>

            <BottomSheet
                open={isOpen}
                onOpenChange={setIsOpen}
                title={t('trace.title')}
                subtitle={t('trace.subtitle')}
            >
                <Stack gap={6} maxW="900px" mx="auto" pb={8}>
                    <Text textStyle="body" color="text">{t('trace.description')}</Text>

                    <SimpleGrid columns={{ base: 1, md: entries.length > 1 ? 2 : 1 }} gap={4}>
                        {traces.map((trace, index) => {
                            const entry = entries[index]
                            const label = labels[entry.id]
                            return (
                                <Stack
                                    key={trace.entryId}
                                    data-testid={`trace-${trace.entryId}`}
                                    gap={4}
                                    p={4}
                                    borderRadius="surface"
                                    borderWidth="1px"
                                    borderColor="border"
                                >
                                    {/* The sheet covers the legend that maps A and B to
                                        their entries, so each column names itself. */}
                                    <Stack gap={1}>
                                        <Flex align="center" gap={2} minW={0}>
                                            {label?.chip && <SubjectChip chip={label.chip} />}
                                            <Text textStyle="cardTitle" color="text" truncate translate="no">
                                                {entry.cultivarName}
                                            </Text>
                                        </Flex>
                                        <Text textStyle="bodySm" color="muted" translate="no">
                                            {[entry.standardName || t('calculator.standardOther'), label?.detail]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </Text>
                                    </Stack>

                                    <Stack gap={1}>
                                        <Text textStyle="label" color="muted">{t('trace.inputsTitle')}</Text>
                                        {trace.inputs.map((input) => (
                                            <Flex key={input.labelKey} justify="space-between" gap={3}>
                                                <Text textStyle="bodySm" color="muted">{t(input.labelKey)}</Text>
                                                <Text textStyle="bodySm" color="text" fontVariantNumeric="tabular-nums">
                                                    {input.value}
                                                </Text>
                                            </Flex>
                                        ))}
                                    </Stack>

                                    <Stack gap={4}>
                                        <Text textStyle="label" color="muted">{t('trace.stepsTitle')}</Text>
                                        {trace.steps.map((step) => (
                                            <Box key={step.labelKey}>
                                                <Text textStyle="bodySm" color="text" fontWeight="semibold">
                                                    {t(step.labelKey)}
                                                </Text>
                                                {/* The plain sentence comes before the arithmetic: the
                                                    formula is the proof, not the explanation. */}
                                                <Text textStyle="bodySm" color="muted" mb={1}>
                                                    {t(step.helpKey)}
                                                </Text>
                                                <Flex justify="space-between" gap={3} align="baseline">
                                                    <Text
                                                        textStyle="bodySm"
                                                        color="muted"
                                                        fontVariantNumeric="tabular-nums"
                                                        translate="no"
                                                    >
                                                        {step.expression}
                                                    </Text>
                                                    <Text
                                                        textStyle="bodySm"
                                                        color="text"
                                                        fontWeight="semibold"
                                                        fontVariantNumeric="tabular-nums"
                                                    >
                                                        = {step.value}
                                                    </Text>
                                                </Flex>
                                            </Box>
                                        ))}
                                    </Stack>
                                </Stack>
                            )
                        })}
                    </SimpleGrid>

                    {entries.length > 1 && (
                        <Stack gap={4}>
                            <Box>
                                <Text textStyle="label" color="muted">{t('trace.deltaTitle')}</Text>
                                {/* Named, like the columns above: the rule is read as a
                                    statement about these two entries, not about A and B. */}
                                <Text textStyle="body" color="text">
                                    {t('trace.deltaRule', { a: nameOf(entries[0]), b: nameOf(entries[1]) })}
                                </Text>
                            </Box>
                            <Box>
                                <Text textStyle="label" color="muted">{t('trace.verdictTitle')}</Text>
                                <Text textStyle="body" color="text">{t('trace.verdictRule')}</Text>
                            </Box>
                        </Stack>
                    )}

                    <Text textStyle="bodySm" color="muted">{t('trace.checkItYourself')}</Text>
                </Stack>
            </BottomSheet>
        </>
    )
}
