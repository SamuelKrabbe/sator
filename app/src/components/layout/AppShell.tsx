import { Box, Flex } from '@chakra-ui/react'
import { useEffect, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { dismissUndoToastOutside } from '@/components/ui'
import { InstallStepsSheet } from '@/features/install'
import { Header } from './Header'
import { Footer } from './Footer'
import { Navigation, useNavigationVariant } from './Navigation'

export function AppShell({ children }: { children: ReactNode }) {
  const variant = useNavigationVariant()
  const { pathname } = useLocation()

  // Child effects run first, so a toast a page raises while consuming a navigation already
  // carries the new path and survives.
  useEffect(() => dismissUndoToastOutside(pathname), [pathname])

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
          // The bar variant's clearance lives on Footer so its background reaches the bar;
          // rail and drawer keep their spacing here.
          pb={variant === 'bar' ? undefined : 7}
        >
          {/* Page content otherwise ends flush against the footer's top
              border, which then reads as a hairline under the last card. */}
          <Box as="main" flex="1" pb={{ base: 6, md: 8 }}>
            {children}
          </Box>
          <Footer />
        </Flex>
      </Flex>
      <InstallStepsSheet />
    </Flex>
  )
}
