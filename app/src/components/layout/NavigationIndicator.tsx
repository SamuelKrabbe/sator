import { motion } from 'motion/react'
import { springs } from '@/theme/springs'

// One layoutId across all items in a variant: motion animates the pill from
// the old item to the new one instead of cross-fading two of them.
const { stiffness, damping, mass } = springs.expressive.spatial.fast

export function NavigationIndicator({ borderRadius }: { borderRadius: string }) {
  return (
    <motion.div
      layoutId="nav-indicator"
      transition={{ type: 'spring', stiffness, damping, mass }}
      style={{
        position: 'absolute',
        inset: 0,
        borderRadius,
        background: 'var(--chakra-colors-secondary-container)',
      }}
    />
  )
}
