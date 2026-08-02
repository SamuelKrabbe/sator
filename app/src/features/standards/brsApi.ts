import { API_BASE, jsonFetch, parseResponse } from "@/lib/api";
import { withRefresh, SessionExpiredError } from "@/features/auth";
import { openDB } from "@/lib/db";
import type { StandardWithPms } from "./types";

const ENDPOINT = `${API_BASE}/standards/brs`;
const STORE = "brs_standards";

type CachedBrsStandard = StandardWithPms & { sessionBrandId: string };

async function cacheBrsStandards(standards: StandardWithPms[], sessionBrandId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    store.clear();
    standards.forEach((s) => store.put({ ...s, sessionBrandId } satisfies CachedBrsStandard));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Same rationale as features/standards/storage.ts's deleteAllStandards:
// resolved BRS standards (standard names plus per-cultivar PMS tables) are
// only meaningful within the brand session that fetched them, so logout
// clears this store the same way it clears the plain `standards` one.
export async function deleteAllBrsStandards(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// A cache written by a different session's brand is exactly as good as no
// cache at all — never let stale, unrelated-brand data surface here (same
// pattern as features/brs/api.ts's getCachedBrsBrand).
async function getCachedBrsStandards(sessionBrandId: string): Promise<StandardWithPms[]> {
  const db = await openDB();
  const cached = await new Promise<CachedBrsStandard[]>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as CachedBrsStandard[]);
    req.onerror = () => reject(req.error);
  });

  if (cached.length > 0 && cached[0].sessionBrandId !== sessionBrandId) return [];

  return cached.map((s) => ({ id: s.id, name: s.name, pms: s.pms }));
}

// Network-first, unlike the cache-first useStandards(): the resolved BRS
// brand depends on a can_sell_brs flag whose changes broadcast on the
// partner_brands SSE entity, not brand_standards — a cached copy could
// therefore be resolved under a license the brand no longer holds. The
// cache is an offline fallback only.
export async function getBrsStandards(sessionBrandId: string): Promise<StandardWithPms[]> {
  let res: Response;
  try {
    res = await withRefresh(() => jsonFetch(ENDPOINT, "GET"));
  } catch (e) {
    if (e instanceof SessionExpiredError) throw e;
    return getCachedBrsStandards(sessionBrandId);
  }
  // No default BRS brand configured: an empty dropdown that falls through to
  // the "Other" custom-PMS option, not an error state.
  if (res.status === 404) return [];
  const standards = await parseResponse<StandardWithPms[]>(res, "Failed to fetch BRS standards");
  await cacheBrsStandards(standards, sessionBrandId);
  return standards;
}
