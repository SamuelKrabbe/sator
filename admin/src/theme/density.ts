// Per-app on purpose: tokens.ts is byte-identical across both apps and these differ.
export const density = {
  control: '36px',
  row: '40px',
  // Chakra spacing step, not px — 6 === 24px.
  gutter: 6,
  touch: '32px',
  icon: 'icon.sm',
} as const
