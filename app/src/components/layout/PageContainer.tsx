import { Container } from '@chakra-ui/react'
import { type ReactNode } from 'react'

// O espaço inferior fica na coluna do AppShell: o Footer renderiza abaixo do main, e
// padding só no main o deixaria sob a barra.
export function PageContainer({ children }: { children: ReactNode }) {
  return (
    <Container maxW="8xl" marginInline="auto" px={{ base: 4, md: 6, xl: 8 }} pt={4}>
      {children}
    </Container>
  )
}
