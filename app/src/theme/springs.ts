// Valores exatos dos motion tokens do androidx.compose.material3. Expressive é o padrão;
// Standard serve às superfícies utilitárias.

export interface Spring {
  dampingRatio: number
  stiffness: number
  mass: number
  /** c = 2ζ√(k·m): o que uma biblioteca de animação recebe, derivado da razão do M3. */
  damping: number
}

export interface SpringSpeeds {
  default: Spring
  fast: Spring
  slow: Spring
}

export interface SpringScheme {
  /** Posição, tamanho, forma, rotação. Pode passar do alvo. */
  spatial: SpringSpeeds
  /** Cor e opacidade. Nunca passa do alvo: ζ é exatamente 1. */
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
