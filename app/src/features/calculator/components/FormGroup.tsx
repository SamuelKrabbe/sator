import { Box, Flex, Stack, Text } from '@chakra-ui/react'
import { useId, type ReactNode } from 'react'

interface FormGroupProps {
    title: string
    /** Ação do form inteiro, na linha do título. */
    action?: ReactNode
    children: ReactNode
}

/** Um bloco nomeado do form no desktop; no celular os campos seguem numa lista só. */
export function FormGroup({ title, action, children }: FormGroupProps) {
    const titleId = useId()
    return (
        <Box role="group" aria-labelledby={titleId}>
            <Flex align="center" justify="space-between" gap={3} mb={3}>
                <Text as="h2" id={titleId} textStyle="cardTitle" color="text">{title}</Text>
                {action}
            </Flex>
            <Stack gap={3}>{children}</Stack>
        </Box>
    )
}
