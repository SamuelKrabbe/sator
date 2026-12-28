import { Flex, Text } from '@chakra-ui/react'
import { MdCalculate } from 'react-icons/md'
import { EmptyState } from '@/components/common/EmptyState'
import { useLanguage } from '@/i18n'

/** O painel de resultados do desktop antes do primeiro cálculo. Só diz o que virá: um campo ou
 * botão aqui parecia parte do que preencher. */
export function ResultsEmpty() {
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
            <Text as="h2" textStyle="cardTitle" color="text">{t('calculator.resultsTitle')}</Text>
            <Flex flex="1 0 auto" align="center" justify="center">
                <EmptyState
                    icon={MdCalculate}
                    title={t('calculator.resultsEmptyTitle')}
                    description={t('calculator.resultsEmpty')}
                />
            </Flex>
        </Flex>
    )
}
