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

/**
 * Disclosure, não select: os dois cálculos ficam na tela ao mesmo tempo sem custar
 * altura acima do veredito.
 */
export function ComparisonDetails({ entries, onRemove, onEdit, defaultOpen = false }: ComparisonDetailsProps) {
    const { t } = useLanguage()
    // Cards lado a lado mostram uma grandeza, então as casas decimais se decidem entre todos;
    // uma entrada cujo snapshot não tem o número não vota.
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

    // lazyMount + unmountOnExit: sem os dois, o conteúdo recolhido segue no DOM (só
    // oculto), e os cards renderizam e continuam visíveis às queries.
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
                    // O gatilho lê o data-state do collapsible; o ícone é filho dele, então o seletor
                    // fica aqui. Movimento reduzido tira o giro, não o estado.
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
