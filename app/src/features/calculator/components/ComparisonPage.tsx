import { Box, Button, Heading, HStack, SimpleGrid } from '@chakra-ui/react'
import { useNavigate } from 'react-router-dom'
import { MdOutlineBalance } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { EmptyState } from '@/components/common'
import { ComparisonCard, useComparisons } from '@/features/calculator'

export function ComparisonPage() {
    const { t } = useLanguage()
    const navigate = useNavigate()
    const { comparisons, removeComparison, clearComparisons } = useComparisons()

    if (comparisons.length === 0) {
        return (
            <EmptyState
                icon={MdOutlineBalance}
                title={t('comparison.emptyTitle')}
                description={t('comparison.empty')}
                action={{ label: t('calculator.calculateButton'), onClick: () => navigate('/') }}
            />
        )
    }

    return (
        <Box>
            <HStack justify="space-between" align="center" mb={4}>
                <Heading textStyle="sectionTitle" color="text">{t('comparison.title')}</Heading>
                <Button size="xs" variant="outline" onClick={clearComparisons}>
                    {t('comparison.clearAll')}
                </Button>
            </HStack>

            <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} gap={4}>
                {comparisons.map((entry) => (
                    <ComparisonCard key={entry.id} entry={entry} onRemove={removeComparison} />
                ))}
            </SimpleGrid>
        </Box>
    )
}
