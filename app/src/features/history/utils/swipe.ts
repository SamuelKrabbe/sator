// Share of the row's width that commits a swipe, as in Gmail and Google Tasks.
const DISMISS_RATIO = 0.4
// A flick commits earlier, but only past a short distance so a tap's jitter never removes a row.
const FLICK_VELOCITY = 500
const FLICK_MIN_OFFSET = 48

interface SwipeRelease {
  /** Horizontal distance from rest, in px; the sign is the direction. */
  offset: number
  /** Horizontal velocity at release, in px/s. */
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
