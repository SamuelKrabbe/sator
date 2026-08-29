// Per-app on purpose: tokens.ts is byte-identical across both apps and these differ.
// app/ is used one-handed, outdoors, on a phone.
export const density = {
  control: '48px',
  row: '56px',
  // Chakra spacing step, not px — 4 === 16px.
  gutter: 4,
  touch: '44px',
  icon: 'icon.md',
} as const
