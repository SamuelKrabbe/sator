import type { Ref } from 'react'
import { Box, CloseButton, Flex, Stack, Text } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'
import { HEADER_TOTAL_HEIGHT, NAV_RAIL_WIDTH } from '@/constants/layout'
import type { EntryLabel } from '../utils/entryLabel'
import type { ComparisonEntry } from '@/features/calculator'

interface ComparisonSubjectsProps {
    entries: ComparisonEntry[]
    labels: Record<string, EntryLabel>
    onRemove: (id: string) => void
    ref?: Ref<HTMLDivElement>
}

// The chip is the identity every cramped surface below uses, so this list is the
// legend that gives it meaning — and the only place that spells out what differs.
export function ComparisonSubjects({ entries, labels, onRemove, ref }: ComparisonSubjectsProps) {
    const { t } = useLanguage()

    return (
        <Stack gap={2} ref={ref}>
            {entries.map((entry) => {
                const label = labels[entry.id]

                return (
                    <Flex
                        key={entry.id}
                        align="center"
                        justify="space-between"
                        gap={3}
                        px={3}
                        py={2}
                        borderRadius="control"
                        bg="surfaceContainer"
                    >
                        <Flex align="center" gap={2} minW={0}>
                            {label?.chip && <SubjectChip chip={label.chip} />}
                            <Flex align="baseline" gap={2} minW={0}>
                                <Text textStyle="body" color="text" truncate translate="no">
                                    {entry.cultivarName}
                                </Text>
                                <Text textStyle="bodySm" color="muted" truncate>
                                    {entry.standardName || t('calculator.standardOther')}
                                </Text>
                                {label?.detail && (
                                    <Text textStyle="bodySm" color="muted" flexShrink={0} translate="no">
                                        {label.detail}
                                    </Text>
                                )}
                            </Flex>
                        </Flex>
                        <CloseButton
                            size="sm"
                            boxSize={12}
                            aria-label={t('comparison.removeLabel')}
                            onClick={() => onRemove(entry.id)}
                        />
                    </Flex>
                )
            })}
        </Stack>
    )
}

export function SubjectChip({ chip }: { chip: string }) {
    const { t } = useLanguage()

    return (
        <Flex
            align="center"
            justify="center"
            boxSize="24px"
            flexShrink={0}
            borderRadius="full"
            bg="secondaryContainer"
            color="onSecondaryContainer"
            textStyle="label"
            aria-label={t('comparison.chipLabel', { chip })}
            translate="no"
        >
            {chip}
        </Flex>
    )
}

// Takes over once the full legend scrolls away: below it the chips are the only
// identity on screen, and a legend you cannot see is worse than none at all.
export function ComparisonLegendBar({ labels, isVisible }: { labels: EntryLabel[]; isVisible: boolean }) {
    const { t } = useLanguage()

    return (
        <Box
            // Fixed, not sticky: an in-flow bar would reserve a blank strip
            // directly under the legend it duplicates. Full-bleed and square like the
            // app bar it hangs from; from md it starts past the navigation rail.
            position="fixed"
            top={HEADER_TOTAL_HEIGHT}
            left={{ base: 0, md: NAV_RAIL_WIDTH }}
            right={0}
            zIndex="docked"
            borderBottom="1px solid"
            borderColor="border"
            bg="surfaceContainer.high"
            aria-label={t('comparison.legendTitle')}
            aria-hidden={!isVisible}
            opacity={isVisible ? 1 : 0}
            pointerEvents={isVisible ? 'auto' : 'none'}
            transition="opacity 150ms ease"
        >
            <Flex align="center" gap={4} maxW="900px" mx="auto" px={{ base: 4, md: 6 }} py={2}>
                {labels.map((label) => (
                    <Flex key={label.id} align="center" gap={2} minW={0}>
                        {label.chip && <SubjectChip chip={label.chip} />}
                        {/* The shared name is noise here — what differs is the whole
                            reason this bar exists, and all that fits at 360px. */}
                        <Text textStyle="bodySm" color="muted" truncate translate="no">
                            {label.detail ?? label.full}
                        </Text>
                    </Flex>
                ))}
            </Flex>
        </Box>
    )
}
