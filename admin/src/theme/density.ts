/** Por app de propósito: tokens.ts é idêntico byte a byte nos dois apps e estes valores diferem. */
export const density = {
  control: '36px',
  row: '40px',
  // Passo de espaçamento do Chakra, não px: 6 === 24px.
  gutter: 6,
  touch: '32px',
  icon: 'icon.sm',
} as const

// Passo do tamanho compacto de cada controle a partir de md (xs 32px, sm 36px).
const COMPACT_STEP = { xs: 8, sm: 9 } as const

/** Abaixo de md o ponteiro é um dedo: o alvo de 48px do M3. A partir de md o controle mantém o tamanho. */
export function touchTarget(size: keyof typeof COMPACT_STEP) {
  const compact = COMPACT_STEP[size]
  return { h: { base: 12, md: compact }, minW: { base: 12, md: compact } } as const
}
