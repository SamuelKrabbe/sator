export function parsePercentage(value: string): number {
  return parseNumber(value) / 100
}

export function parseNumber(value: string): number {
  if (!value) return NaN

  const normalized = value
    .replace(/\s/g, "")
    .replace(",", ".")

  return Number(normalized)
}

export function sanitizePtBrNumberInput(value: string): string {
  return value
    .replace(/[^0-9,]/g, '')
    .replace(/(,.*),/, '$1')
}
