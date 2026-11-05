import { isComparisonHistory, type HistoryEntry } from '../types'

const cultivarsOf = (entry: HistoryEntry): string[] =>
  isComparisonHistory(entry) ? entry.entries.map((side) => side.cultivarName) : [entry.cultivarName]

/**
 * O que o vendedor calculou por último é o que vai escolher em seguida, então a lista de
 * cultivares abre com isso em vez de rolar por todas as espécies.
 */
export function recentCultivarNames(entries: HistoryEntry[], catalogue: ReadonlySet<string>, max = 3): string[] {
  const names: string[] = []
  for (const entry of [...entries].sort((a, b) => b.at - a.at)) {
    for (const name of cultivarsOf(entry)) {
      if (!catalogue.has(name) || names.includes(name)) continue
      names.push(name)
      if (names.length === max) return names
    }
  }
  return names
}
