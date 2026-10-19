// Per-app on purpose: tokens.ts is byte-identical across both apps and these differ.
export const density = {
  control: '36px',
  row: '40px',
  // Chakra spacing step, not px — 6 === 24px.
  gutter: 6,
  touch: '32px',
  icon: 'icon.sm',
} as const

// Step of the compact size each control has from md up (xs 32px, sm 36px).
const COMPACT_STEP = { xs: 8, sm: 9 } as const

// Below md the pointer is a finger: M3's 48px target. From md up the control keeps its size.
export function touchTarget(size: keyof typeof COMPACT_STEP) {
  const compact = COMPACT_STEP[size]
  return { h: { base: 12, md: compact }, minW: { base: 12, md: compact } } as const
}
