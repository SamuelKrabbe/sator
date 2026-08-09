import { motion } from 'motion/react'
import { springs } from '@/theme/springs'

// One layoutId across all items in a variant: motion animates the pill from
// the old item to the new one instead of cross-fading two of them.
const { stiffness, damping, mass } = springs.expressive.spatial.fast

// Plain style prop, not a Chakra style prop — Chakra never resolves the
// token name, so it has to be the CSS var, not the bare token key.
const RADII = {
  indicator: 'var(--chakra-radii-indicator)',
  indicatorLarge: 'var(--chakra-radii-indicator-large)',
} as const

export function NavigationIndicator({ radius }: { radius: keyof typeof RADII }) {
  return (
    <motion.div
      layoutId="nav-indicator"
      transition={{ type: 'spring', stiffness, damping, mass }}
      style={{
        position: 'absolute',
        inset: 0,
        borderRadius: RADII[radius],
        background: 'var(--chakra-colors-secondary-container)',
      }}
    />
  )
}
