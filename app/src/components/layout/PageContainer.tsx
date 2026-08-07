import { Container } from '@chakra-ui/react'
import { type ReactNode } from 'react'

// Gutters, max width and top spacing only. Bottom clearance for the fixed
// navigation bar lives on AppShell's content column, because Footer renders
// below main and padding main alone would leave the footer under the bar.
export function PageContainer({ children }: { children: ReactNode }) {
  return (
    <Container maxW="8xl" marginInline="auto" px={{ base: 4, md: 6, xl: 8 }} pt={4}>
      {children}
    </Container>
  )
}
