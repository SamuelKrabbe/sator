import type { CultivarCreateRequest, CultivarDetailsRequest, CultivarResponse, CultivarUpdateRequest, PlannedEntry } from "./types";

export interface ImportDeps {
  createCultivar: (data: CultivarCreateRequest) => Promise<CultivarResponse>;
  updateCultivar: (id: string, data: CultivarUpdateRequest) => Promise<unknown>;
  saveDetails: (cultivarId: string, data: CultivarDetailsRequest, hasExisting: boolean) => Promise<unknown>;
}

export interface ImportOutcome {
  saved: string[];
  failed: { name: string; error: unknown }[];
}

// One at a time: the API has no bulk route, and a failure then names the entry it stopped on.
// An entry's first failing step ends that entry, so details never land on a cultivar that was not created.
export async function runImport(
  entries: PlannedEntry[],
  deps: ImportDeps,
  onProgress?: (done: number, total: number) => void,
): Promise<ImportOutcome> {
  const outcome: ImportOutcome = { saved: [], failed: [] };
  for (const [i, entry] of entries.entries()) {
    try {
      let id = entry.existing?.id ?? "";
      if (entry.create) id = (await deps.createCultivar(entry.create)).id;
      else if (entry.patch) await deps.updateCultivar(id, entry.patch);
      if (entry.details && entry.detailsAction) await deps.saveDetails(id, entry.details, entry.detailsAction === "update");
      outcome.saved.push(entry.name);
    } catch (error) {
      outcome.failed.push({ name: entry.name, error });
    }
    onProgress?.(i + 1, entries.length);
  }
  return outcome;
}
