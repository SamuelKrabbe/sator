// Por app de propósito: tokens.ts é idêntico byte a byte nos dois apps e estes diferem.
// O app/ é usado com uma mão, ao ar livre, no celular.
export const density = {
  control: '48px',
  row: '56px',
  // Passo de espaçamento do Chakra, não px: 4 === 16px.
  gutter: 4,
  touch: '44px',
  icon: 'icon.md',
} as const
