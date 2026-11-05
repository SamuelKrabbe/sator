import { useToken } from '@chakra-ui/react'
import { motion } from 'motion/react'
import { springs } from '@/theme/springs'

// Um layoutId para todos os itens de uma variante: o motion anima a pílula do item
// antigo ao novo em vez de fazer cross-fade de duas.
const { stiffness, damping, mass } = springs.expressive.spatial.fast

export function NavigationIndicator({ radius }: { radius: 'indicator' | 'indicatorLarge' }) {
  // O motion reescreve borderRadius a cada frame de projeção e o lê como número, então
  // um var() vira 0 e deixa a pílula quadrada.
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
