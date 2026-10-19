import { Collapsible, Flex, SimpleGrid, Text } from '@chakra-ui/react'
import { MdExpandMore } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { parseCalculatedNumber } from '@/utils/numbers'
import { ComparisonCard } from './ComparisonCard'
import type { ComparisonEntry } from '@/features/calculator'

interface ComparisonDetailsProps {
    entries: ComparisonEntry[]
    onRemove: (id: string) => void
    onEdit: (id: string) => void
    defaultOpen?: boolean
}

// A disclosure, not a select: both calculations must stay on screen at once, while
// costing no height above the verdict.
export function ComparisonDetails({ entries, onRemove, onEdit, defaultOpen = false }: ComparisonDetailsProps) {
    const { t } = useLanguage()
    // Side-by-side cards show one quantity, so decimals are decided across all of them; an
    // entry whose snapshot has no figure does not vote.
    const seedFigures = entries
        .map((entry) =>
            parseCalculatedNumber(
                (entry.form.plantationMethod === 'throw'
                    ? entry.result?.pureAndViableSeedsPerM2
                    : entry.result?.pureAndViableSeedsPerLinearM),
            ),
        )
        .filter((value) => Number.isFinite(value))
    const countScale = seedFigures.length > 0 ? Math.max(...seedFigures.map(Math.abs)) : undefined

    // lazyMount + unmountOnExit: without both, the collapsed content is still
    // in the DOM (just hidden), so the cards render and stay query-visible.
    return (
        <Collapsible.Root defaultOpen={defaultOpen} lazyMount unmountOnExit>
            <Collapsible.Trigger asChild>
                <Flex
                    as="button"
                    align="center"
                    gap={2}
                    w="full"
                    px={3}
                    py={3}
                    minH={12}
                    borderRadius="control"
                    bg="surfaceContainer"
                    color="text"
                    // The trigger reads the collapsible's data-state; the icon is its child, so
                    // the selector lives here. Reduced motion drops the turn, not the state.
                    css={{
                        '& > svg': { transition: 'transform 200ms ease' },
                        '&[data-state=open] > svg': { transform: 'rotate(180deg)' },
                        '@media (prefers-reduced-motion: reduce)': { '& > svg': { transition: 'none' } },
                    }}
                >
                    <MdExpandMore size={18} />
                    <Text textStyle="label">{t('comparison.detailsTitle')}</Text>
                </Flex>
            </Collapsible.Trigger>
            <Collapsible.Content>
                <SimpleGrid columns={{ base: 1, md: 2 }} gap={4} pt={4}>
                    {entries.map((entry) => (
                        <ComparisonCard
                            key={entry.id}
                            entry={entry}
                            onRemove={onRemove}
                            onEdit={onEdit}
                            countScale={countScale}
                        />
                    ))}
                </SimpleGrid>
            </Collapsible.Content>
        </Collapsible.Root>
    )
}
