// NFD splits an accented letter into base plus mark; dropping the marks leaves the base.
export function normalizeForSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

export function filterGroups<T extends { label: string; options: { label: string; value: string }[] }>(
  groups: T[],
  query: string,
): T[] {
  const needle = normalizeForSearch(query.trim())
  if (!needle) return groups
  return groups
    .map((group) => ({
      ...group,
      options: group.options.filter((option) => normalizeForSearch(option.label).includes(needle)),
    }))
    .filter((group) => group.options.length > 0)
}

// Each source character is normalised on its own, because normalising the whole label
// can change its length and the match would no longer index into the original.
export function splitMatch(label: string, query: string): [before: string, match: string, after: string] | null {
  const needle = normalizeForSearch(query.trim())
  if (!needle) return null

  const chars = Array.from(label)
  let normalized = ''
  // starts[i] is the source index where normalized character i begins.
  const starts: number[] = []
  let offset = 0
  for (const char of chars) {
    const piece = normalizeForSearch(char)
    for (let i = 0; i < piece.length; i++) starts.push(offset)
    normalized += piece
    offset += char.length
  }

  const at = normalized.indexOf(needle)
  if (at === -1) return null

  const from = starts[at]
  let to = at + needle.length < starts.length ? starts[at + needle.length] : label.length
  // A combining mark normalises to nothing, so it trails the letter it modifies.
  while (to < label.length && normalizeForSearch(label[to]) === '') to++
  return [label.slice(0, from), label.slice(from, to), label.slice(to)]
}

// A value in two groups would render twice and collide as a list key, so a recent option
// is moved out of its species group rather than copied.
export function withRecentGroup<O extends { label: string; value: string }, G extends { label: string; options: O[] }>(
  groups: G[],
  recentNames: string[],
  label: string,
): { label: string; options: O[] }[] {
  const byValue = new Map(groups.flatMap((group) => group.options).map((option) => [option.value, option]))
  const recent = recentNames.flatMap((name) => byValue.get(name) ?? [])
  if (recent.length === 0) return groups

  const taken = new Set(recent.map((option) => option.value))
  const rest = groups
    .map((group) => ({ ...group, options: group.options.filter((option) => !taken.has(option.value)) }))
    .filter((group) => group.options.length > 0)
  return [{ label, options: recent }, ...rest]
}
