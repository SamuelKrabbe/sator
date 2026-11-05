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

/**
 * O veredito é argumento de venda, então a conta tem de ser conferível à mão. É uma folha:
 * aberta inline na página, enterrava o argumento que existe para defender.
 */
export function CalculationTrace({ entries, labels }: CalculationTraceProps) {
    const { t, locale, language } = useLanguage()
    const [isOpen, setIsOpen] = useState(false)

    const traces = useMemo(
        () => entries.map((entry) => buildCalculationTrace(entry, locale, language)),
        [entries, locale, language],
    )

    return (
        <>
            <Button
                variant="outline"
                size="sm"
                minH={12}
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
                                    {/* A folha cobre a legenda que liga A e B às entradas,
                                        então cada coluna se nomeia. */}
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
                                                {/* A frase simples vem antes da conta: a fórmula é a
                                                    prova, não a explicação. */}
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
                                {/* Números redondos, não estas entradas: 201.976 ÷ 159.396 prova a
                                    regra sem mostrá-la, e os passos acima já mostram. */}
                                <Text textStyle="body" color="text">{t('trace.deltaRule')}</Text>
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
