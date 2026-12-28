/* eslint-disable react-refresh/only-export-components -- AppShell e a
   Navigation deste arquivo usam useNavigationVariant; num arquivo próprio ele
   viraria uma terceira superfície pública. */
import { useBreakpointValue } from '@chakra-ui/react'
import { useLocation } from 'react-router-dom'
import { NAV_ITEMS, RAIL_ITEMS } from '@/constants/navigation'
import { NavigationBar } from './NavigationBar'
import { NavigationRail } from './NavigationRail'

export type NavigationVariant = 'bar' | 'rail'

// Escolhido em JS: com toggle de CSS as três variantes ficam no DOM e um teste acha
// cada link três vezes. ssr:false evita um re-render de chute e correção.
export function useNavigationVariant(): NavigationVariant {
  // Três destinos nunca justificaram um drawer de 360px: o M3 mantém o rail do medium
  // para cima até uma janela ter destinos para preencher um.
  return useBreakpointValue<NavigationVariant>({ base: 'bar', md: 'rail' }, { ssr: false }) ?? 'bar'
}

export function Navigation() {
  const variant = useNavigationVariant()
  const { pathname } = useLocation()

  if (variant === 'rail') return <NavigationRail items={RAIL_ITEMS} activePath={pathname} />
  return <NavigationBar items={NAV_ITEMS} activePath={pathname} />
}
