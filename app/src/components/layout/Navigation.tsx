/* eslint-disable react-refresh/only-export-components -- useNavigationVariant
   is consumed by AppShell (Task 7) as well as this file's own Navigation, so
   it can't move to its own file without becoming a third public surface. */
import { useBreakpointValue } from '@chakra-ui/react'
import { useLocation } from 'react-router-dom'
import { NAV_ITEMS } from '@/constants/navigation'
import { NavigationBar } from './NavigationBar'
import { NavigationRail } from './NavigationRail'
import { NavigationDrawer } from './NavigationDrawer'

export type NavigationVariant = 'bar' | 'rail' | 'drawer'

// Selected in JS rather than by CSS display toggling: under CSS all three
// variants sit in the DOM, jsdom applies no media queries, and a test would
// match every link three times and pass at every viewport.
export function useNavigationVariant(): NavigationVariant {
  return useBreakpointValue<NavigationVariant>({ base: 'bar', md: 'rail', xl: 'drawer' }) ?? 'bar'
}

export function Navigation() {
  const variant = useNavigationVariant()
  const { pathname } = useLocation()

  if (variant === 'drawer') return <NavigationDrawer items={NAV_ITEMS} activePath={pathname} />
  if (variant === 'rail') return <NavigationRail items={NAV_ITEMS} activePath={pathname} />
  return <NavigationBar items={NAV_ITEMS} activePath={pathname} />
}
