import type { StandardWithPms } from "@/features/standards";
import { openDB } from "@/lib/db";

const STORE = "standards";

// Not exported: each cached row also records which session's brand fetched
// it, so a read can refuse a different session's stale data. Callers of
// getAllStandards only ever see the plain StandardWithPms shape.
type CachedStandard = StandardWithPms & { sessionBrandId: string };

export async function saveStandards(standards: StandardWithPms[], sessionBrandId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    standards.forEach((s) => store.put({ ...s, sessionBrandId } satisfies CachedStandard));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// A cache written by a different session's brand is exactly as good as no
// cache at all — never let stale, unrelated-brand data surface here (same
// pattern as features/brs/api.ts's getCachedBrsBrand).
export async function getAllStandards(sessionBrandId: string): Promise<StandardWithPms[]> {
  const db = await openDB();
  const cached = await new Promise<CachedStandard[]>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as CachedStandard[]);
    req.onerror = () => reject(req.error);
  });

  if (cached.length > 0 && cached[0].sessionBrandId !== sessionBrandId) return [];

  return cached.map((s) => ({ id: s.id, name: s.name, pms: s.pms }));
}

export async function deleteAllStandards(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
