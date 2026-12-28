import { Box, Flex, Stack, Text } from '@chakra-ui/react'
import type { ReactNode } from 'react'
import { useLanguage } from '@/i18n'
import { ResultMetrics } from './ResultMetrics'

interface ResultsEmptyProps {
    isThrow: boolean
    areaInput: string
    onAreaChange: (value: string) => void
    action: ReactNode
}

/** O painel de resultados do desktop antes do primeiro cálculo: as linhas que virão e o Calcular. */
export function ResultsEmpty({ isThrow, areaInput, onAreaChange, action }: ResultsEmptyProps) {
    const { t } = useLanguage()
    return (
        <Flex
            direction="column"
            flex="1 1 auto"
            minH={0}
            overflowY="auto"
            bg="surfaceContainer.low"
            borderWidth="1px"
            borderColor="border"
            borderRadius="surface"
            p={{ base: 4, xl: 6 }}
        >
            <Text as="h2" textStyle="cardTitle" color="text" mb={4}>{t('calculator.resultsTitle')}</Text>
            <Stack gap={3} flex="1 0 auto">
                <ResultMetrics isThrow={isThrow} areaInput={areaInput} onAreaChange={onAreaChange} />
                <Box mt="auto" pt={3} borderTop="1px solid" borderColor="border">
                    <Text textStyle="bodySm" color="muted" mb={3}>{t('calculator.resultsEmpty')}</Text>
                    {action}
                </Box>
            </Stack>
        </Flex>
    )
}
