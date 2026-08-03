// M3 motion, exact values from androidx.compose.material3
// ExpressiveMotionTokens.kt / StandardMotionTokens.kt. Expressive is the
// default; Standard is available for utilitarian surfaces.
//
// The *values* ship here as typed data with no dependency. The animation
// library that consumes them arrives in P3, alongside the first animated
// surface to verify it against.

export interface Spring {
  dampingRatio: number
  stiffness: number
  mass: number
  /** c = 2ζ√(k·m) — what an animation library takes, derived from M3's ratio. */
  damping: number
}

export interface SpringSpeeds {
  default: Spring
  fast: Spring
  slow: Spring
}

export interface SpringScheme {
  /** Position, size, shape, rotation. Allowed to overshoot. */
  spatial: SpringSpeeds
  /** Colour and opacity. Never overshoots — ζ is exactly 1. */
  effects: SpringSpeeds
}

const MASS = 1

const spring = (dampingRatio: number, stiffness: number): Spring => ({
  dampingRatio,
  stiffness,
  mass: MASS,
  damping: 2 * dampingRatio * Math.sqrt(stiffness * MASS),
})

const effects = (): SpringSpeeds => ({
  default: spring(1.0, 1600),
  fast: spring(1.0, 3800),
  slow: spring(1.0, 800),
})

export const springs: { expressive: SpringScheme; standard: SpringScheme } = {
  expressive: {
    spatial: {
      default: spring(0.8, 380),
      fast: spring(0.6, 800),
      slow: spring(0.8, 200),
    },
    effects: effects(),
  },
  standard: {
    spatial: {
      default: spring(0.9, 700),
      fast: spring(0.9, 1400),
      slow: spring(0.9, 300),
    },
    effects: effects(),
  },
}

export const defaultSprings: SpringScheme = springs.expressive
