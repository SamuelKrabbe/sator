import { Box, Stack, Text } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'

interface ComparisonReportProps {
    paragraphs: string[]
}

export function ComparisonReport({ paragraphs }: ComparisonReportProps) {
    const { t } = useLanguage()

    return (
        <Box p={4} borderRadius="surface" bg="surface" borderWidth="1px" borderColor="border">
            <Text textStyle="sectionTitle" color="text" mb={3}>
                {t('comparison.reportTitle')}
            </Text>
            <Stack gap={3}>
                {paragraphs.map((paragraph) => (
                    <Text key={paragraph} textStyle="body" color="text">
                        {paragraph}
                    </Text>
                ))}
            </Stack>
        </Box>
    )
}
