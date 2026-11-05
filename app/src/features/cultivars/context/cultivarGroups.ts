import type { CultivarGroup, CultivarOptions } from "@/features/cultivars";

// Separado porque o react-refresh quer que arquivos de componente exportem só componentes.
export function buildCultivarGroups(
  cultivars: { id: string; name: string; species_genus: string | null }[],
  unclassifiedLabel: string,
): CultivarGroup[] {
  const byGenus = new Map<string, CultivarOptions[]>();
  for (const c of cultivars) {
    // Nunca divida o binômio: a API informa o gênero comercial, que nenhuma operação de
    // string sobre o valor armazenado consegue produzir.
    const key = c.species_genus || unclassifiedLabel;
    const bucket = byGenus.get(key) ?? [];
    bucket.push({ label: c.name, value: c.name });
    byGenus.set(key, bucket);
  }

  const groups = Array.from(byGenus, ([label, options]) => ({
    label,
    options: options.sort((a, b) => a.label.localeCompare(b.label)),
  }));

  return groups.sort((a, b) => {
    if (a.label === unclassifiedLabel) return 1;
    if (b.label === unclassifiedLabel) return -1;
    return a.label.localeCompare(b.label);
  });
}
