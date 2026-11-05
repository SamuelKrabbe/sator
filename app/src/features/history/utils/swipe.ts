// Fração da largura da linha que confirma um swipe, como no Gmail e no Google Tasks.
const DISMISS_RATIO = 0.4
// Um flick confirma antes, mas só após uma distância mínima,
// para a tremida de um toque nunca remover a linha.
const FLICK_VELOCITY = 500
const FLICK_MIN_OFFSET = 48

interface SwipeRelease {
  /** Distância horizontal do repouso, em px; o sinal é a direção. */
  offset: number
  /** Velocidade horizontal ao soltar, em px/s. */
  velocity: number
  width: number
}

export function shouldDismissSwipe({ offset, velocity, width }: SwipeRelease): boolean {
  if (width <= 0) return false
  const distance = Math.abs(offset)
  if (distance >= width * DISMISS_RATIO) return true
  const sameDirection = Math.sign(offset) === Math.sign(velocity)
  return sameDirection && Math.abs(velocity) >= FLICK_VELOCITY && distance >= FLICK_MIN_OFFSET
}
