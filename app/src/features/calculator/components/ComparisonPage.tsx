import { Box, Button, Heading, HStack, SimpleGrid, Text } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'
import { ComparisonCard, useComparisons } from '@/features/calculator'

export function ComparisonPage() {
    const { t } = useLanguage()
    const { comparisons, removeComparison, clearComparisons } = useComparisons()

    if (comparisons.length === 0) {
        return (
            <Box maxW="560px" mx="auto" py={10} textAlign="center">
                <Heading size="md" color="text" mb={2}>{t('comparison.title')}</Heading>
                <Text fontSize="sm" color="muted">{t('comparison.empty')}</Text>
            </Box>
        )
    }

    return (
        <Box>
            <HStack justify="space-between" align="center" mb={4}>
                <Heading size="md" color="text">{t('comparison.title')}</Heading>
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
