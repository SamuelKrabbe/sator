import type { ComparisonEntry } from '@/features/calculator/types/comparison'
import type { ComparisonHistoryEntry } from '../types'

export interface DeliveredComparisonClient {
  clientName: string
  farmName: string
}

const trimmedOrAbsent = (value: string) => value.trim() || undefined

export function buildComparisonHistoryEntry(
  brandId: string,
  entries: [ComparisonEntry, ComparisonEntry],
  client: DeliveredComparisonClient,
  now: number,
  id: string,
): ComparisonHistoryEntry {
  return {
    id,
    sessionBrandId: brandId,
    kind: 'comparison',
    at: now,
    frozenAt: now,
    clientName: trimmedOrAbsent(client.clientName),
    farmName: trimmedOrAbsent(client.farmName),
    entries,
  }
}
