import type { CultivarGroup, CultivarOptions } from "@/features/cultivars";

// Split out because react-refresh wants component files to export only components.
export function buildCultivarGroups(
  cultivars: { id: string; name: string; species_genus: string | null }[],
  unclassifiedLabel: string,
): CultivarGroup[] {
  const byGenus = new Map<string, CultivarOptions[]>();
  for (const c of cultivars) {
    // Never split the binomial: the API states the trade genus, which no string
    // operation on the stored value can produce.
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
