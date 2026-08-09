// Per-app on purpose, and deliberately NOT in tokens.ts: that file is
// CI-guarded byte-identical across the two apps and these values differ.
// admin/ is desktop-first and trades reach for information density.
export const density = {
  control: '36px',
  row: '40px',
  // Chakra spacing step, not px — 6 === 24px.
  gutter: 6,
  touch: '32px',
  icon: 'icon.sm',
} as const
