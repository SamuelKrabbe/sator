export function parsePercentage(value: string): number {
  return Number(value) / 100
}

export function parseNumber(value: string): number {
  return Number(value)
}

export function sanitizePtBrNumberInput(value: string): string {
  return value
    .replace(/[^0-9,]/g, '')
    .replace(/(,.*),/, '$1')
}
