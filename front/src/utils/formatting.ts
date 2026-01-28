/**
 * "1234.56" → "1234,56"
 */
export function toPtBrFormat(value: string): string {
  return value.replace('.', ',')
}

/**
 * "1234,56" → "1234.56"
 */
export function toInternationalFormat(value: string): string {
  return value.replace(',', '.')
}
