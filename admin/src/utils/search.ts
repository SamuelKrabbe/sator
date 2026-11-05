/** O NFD separa uma letra acentuada em base mais marca; descartar as marcas deixa a base. */
export function normalizeForSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

/** Uma opção fica quando o próprio rótulo ou o do grupo contém a busca, então digitar um gênero
    lista o gênero inteiro. */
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

/** Cada caractere da origem é normalizado sozinho, porque normalizar o rótulo inteiro pode mudar
    o tamanho e o trecho achado não indexaria mais no original. */
export function splitMatch(label: string, query: string): [before: string, match: string, after: string] | null {
  const needle = normalizeForSearch(query.trim())
  if (!needle) return null

  const chars = Array.from(label)
  let normalized = ''
  // starts[i] é o índice na origem onde começa o caractere normalizado i.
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
  // Uma marca combinante normaliza para nada, então segue a letra que modifica.
  while (to < label.length && normalizeForSearch(label[to]) === '') to++
  return [label.slice(0, from), label.slice(from, to), label.slice(to)]
}
