// NFD splits an accented letter into base plus mark; dropping the marks leaves the base.
export function normalizeForSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

// An option stays when its own label or its group's label contains the query, so typing a
// genus lists the whole genus.
export function filterGroups<T extends { label: string; options: { label: string; value: string }[] }>(
  groups: T[],
  query: string,
): T[] {
  const needle = normalizeForSearch(query.trim())
  if (!needle) return groups
  return groups
    .map((group) => {
      if (normalizeForSearch(group.label).includes(needle)) return group
      return {
        ...group,
        options: group.options.filter((option) => normalizeForSearch(option.label).includes(needle)),
      }
    })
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
