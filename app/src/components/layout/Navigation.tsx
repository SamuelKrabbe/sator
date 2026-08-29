/* eslint-disable react-refresh/only-export-components -- useNavigationVariant
   is consumed by AppShell (Task 7) as well as this file's own Navigation, so
   it can't move to its own file without becoming a third public surface. */
import { useBreakpointValue } from '@chakra-ui/react'
import { useLocation } from 'react-router-dom'
import { NAV_ITEMS } from '@/constants/navigation'
import { NavigationBar } from './NavigationBar'
import { NavigationRail } from './NavigationRail'

export type NavigationVariant = 'bar' | 'rail'

// Selected in JS: under a CSS toggle all three variants sit in the DOM and a test
// matches every link three times. ssr:false avoids a guess-then-correct re-render.
export function useNavigationVariant(): NavigationVariant {
  // Three destinations never earned a 360px drawer: M3 keeps the rail from medium
  // up until a window has enough destinations to fill one.
  return useBreakpointValue<NavigationVariant>({ base: 'bar', md: 'rail' }, { ssr: false }) ?? 'bar'
}

export function Navigation() {
  const variant = useNavigationVariant()
  const { pathname } = useLocation()

  if (variant === 'rail') return <NavigationRail items={NAV_ITEMS} activePath={pathname} />
  return <NavigationBar items={NAV_ITEMS} activePath={pathname} />
}
