import { Box, Flex } from '@chakra-ui/react'
import { type ReactNode } from 'react'
import { NAV_BAR_TOTAL_HEIGHT } from '@/constants/layout'
import { Header } from './Header'
import { Footer } from './Footer'
import { Navigation, useNavigationVariant } from './Navigation'

export function AppShell({ children }: { children: ReactNode }) {
  const variant = useNavigationVariant()

  return (
    <Flex direction="column" minH="100dvh">
      <Header />

      <Flex flex="1" minH={0}>
        <Navigation />

        <Flex
          direction="column"
          flex="1"
          // Without minW a wide table or a long unbroken string pushes this
          // flex item past the viewport instead of scrolling inside it.
          minW={0}
          // Only the bar is fixed, so only the bar needs clearing. The rail
          // and drawer are in flow.
          pb={variant === 'bar' ? `calc(${NAV_BAR_TOTAL_HEIGHT} + 1rem)` : 7}
        >
          <Box as="main" flex="1">
            {children}
          </Box>
          <Footer />
        </Flex>
      </Flex>
    </Flex>
  )
}
