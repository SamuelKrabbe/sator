import { isComparisonHistory, type HistoryEntry } from '../types'

const cultivarsOf = (entry: HistoryEntry): string[] =>
  isComparisonHistory(entry) ? entry.entries.map((side) => side.cultivarName) : [entry.cultivarName]

// What the seller calculated last is what they will pick next, so the cultivar list
// opens with it instead of a scroll through every species.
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
