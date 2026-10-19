import type { HistoryEntry } from '../types'

// What the seller calculated last is what they will pick next, so the cultivar list
// opens with it instead of a scroll through every species.
export function recentCultivarNames(entries: HistoryEntry[], catalogue: ReadonlySet<string>, max = 3): string[] {
  const names: string[] = []
  for (const entry of [...entries].sort((a, b) => b.at - a.at)) {
    if (!catalogue.has(entry.cultivarName) || names.includes(entry.cultivarName)) continue
    names.push(entry.cultivarName)
    if (names.length === max) break
  }
  return names
}
