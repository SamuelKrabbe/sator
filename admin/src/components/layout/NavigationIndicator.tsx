import { useToken } from '@chakra-ui/react'
import { motion } from 'motion/react'
import { springs } from '@/theme/springs'

// One layoutId across all items in a variant: motion animates the pill from
// the old item to the new one instead of cross-fading two of them.
const { stiffness, damping, mass } = springs.expressive.spatial.fast

export function NavigationIndicator({ radius }: { radius: 'indicator' | 'indicatorLarge' }) {
  // motion rewrites borderRadius inline on every layout-projection frame and
  // parses it as a number — a var() reads as 0 and squares the pill, so the
  // token has to be resolved to its px value here.
  const [value] = useToken('radii', radius)
  return (
    <motion.div
      layoutId="nav-indicator"
      transition={{ type: 'spring', stiffness, damping, mass }}
      style={{
        position: 'absolute',
        inset: 0,
        borderRadius: value,
        background: 'var(--chakra-colors-secondary-container)',
      }}
    />
  )
}
