// O NFD separa letra acentuada em base mais marca; descartar as marcas deixa a base.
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

// Cada caractere de origem é normalizado sozinho, porque normalizar o rótulo inteiro
// pode mudar o tamanho e o match não indexaria mais o original.
export function splitMatch(label: string, query: string): [before: string, match: string, after: string] | null {
  const needle = normalizeForSearch(query.trim())
  if (!needle) return null

  const chars = Array.from(label)
  let normalized = ''
  // starts[i] é o índice de origem onde começa o caractere normalizado i.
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
  // Uma marca combinante normaliza para nada, então fica atrás da letra que modifica.
  while (to < label.length && normalizeForSearch(label[to]) === '') to++
  return [label.slice(0, from), label.slice(from, to), label.slice(to)]
}

// Um valor em dois grupos renderizaria duas vezes e colidiria como key, então uma opção
// recente sai do grupo da espécie em vez de ser copiada.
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
