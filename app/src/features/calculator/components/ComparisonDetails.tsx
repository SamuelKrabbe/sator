import { Collapsible, Flex, SimpleGrid, Text } from '@chakra-ui/react'
import { MdExpandMore } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { ComparisonCard } from './ComparisonCard'
import type { ComparisonEntry } from '@/features/calculator'

interface ComparisonDetailsProps {
    entries: ComparisonEntry[]
    onRemove: (id: string) => void
    defaultOpen?: boolean
}

// A disclosure, not a select: the two calculations must stay simultaneous —
// the screen exists to hold them side by side — while costing no vertical
// space above the verdict until someone asks for the inputs.
export function ComparisonDetails({ entries, onRemove, defaultOpen = false }: ComparisonDetailsProps) {
    const { t } = useLanguage()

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
                    borderRadius="control"
                    bg="surfaceContainer.low"
                    color="text"
                >
                    <MdExpandMore size={18} />
                    <Text textStyle="label">{t('comparison.detailsTitle')}</Text>
                </Flex>
            </Collapsible.Trigger>
            <Collapsible.Content>
                <SimpleGrid columns={{ base: 1, md: 2 }} gap={4} pt={4}>
                    {entries.map((entry) => (
                        <ComparisonCard key={entry.id} entry={entry} onRemove={onRemove} />
                    ))}
                </SimpleGrid>
            </Collapsible.Content>
        </Collapsible.Root>
    )
}
