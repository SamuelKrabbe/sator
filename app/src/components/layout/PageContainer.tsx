import { Container } from '@chakra-ui/react'
import { type ReactNode } from 'react'

// Bottom clearance lives on AppShell's column: the Footer renders below main, so
// padding main alone would leave it under the bar.
export function PageContainer({ children }: { children: ReactNode }) {
  return (
    <Container maxW="8xl" marginInline="auto" px={{ base: 4, md: 6, xl: 8 }} pt={4}>
      {children}
    </Container>
  )
}
