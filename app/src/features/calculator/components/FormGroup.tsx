import { Box, Stack, Text } from '@chakra-ui/react'
import { useId, type ReactNode } from 'react'

interface FormGroupProps {
    title: string
    children: ReactNode
}

/** Um bloco nomeado do form no desktop; no celular os campos seguem numa lista só. */
export function FormGroup({ title, children }: FormGroupProps) {
    const titleId = useId()
    return (
        <Box role="group" aria-labelledby={titleId}>
            <Text as="h2" id={titleId} textStyle="cardTitle" color="text" mb={3}>{title}</Text>
            <Stack gap={3}>{children}</Stack>
        </Box>
    )
}
