import { API_BASE, jsonFetch, parseResponse } from "@/lib/api";
import { withRefresh, SessionExpiredError } from "@/features/auth";
import { openDB } from "@/lib/db";
import type { BrsBrand } from "./types";

const ENDPOINT = `${API_BASE}/brs-brand`;
const STORE = "brs_brand";

// Not exported: the cache also records which session's brand fetched it, so
// a fallback read can refuse a different session's stale data. Callers of
// getBrsBrand only ever see the plain BrsBrand shape.
type CachedBrsBrand = BrsBrand & { sessionBrandId: string };

async function cacheBrsBrand(brand: BrsBrand, sessionBrandId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    store.clear();
    store.put({ ...brand, sessionBrandId });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getCachedBrsBrand(sessionBrandId: string): Promise<BrsBrand | null> {
  const db = await openDB();
  const cached = await new Promise<CachedBrsBrand | null>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result as CachedBrsBrand[])[0] ?? null);
    req.onerror = () => reject(req.error);
  });

  // A cache written by a different session's brand is exactly as good as no
  // cache at all — never let stale, unrelated-brand data surface here.
  if (!cached || cached.sessionBrandId !== sessionBrandId) return null;

  return {
    id: cached.id,
    name: cached.name,
    partner_logo_image_id: cached.partner_logo_image_id,
    brand_logo_image_id: cached.brand_logo_image_id,
  };
}

// Protected. Returns null on 404 ("no BRS brand configured yet"), which the
// UI renders as a state rather than treating as an error. On network failure
// (e.g. offline), falls back to whatever brand is cached from the last
// successful fetch made by this same session's brand.
export async function getBrsBrand(sessionBrandId: string): Promise<BrsBrand | null> {
  let res: Response;
  try {
    res = await withRefresh(() => jsonFetch(ENDPOINT, "GET"));
  } catch (e) {
    if (e instanceof SessionExpiredError) throw e;
    return getCachedBrsBrand(sessionBrandId);
  }
  if (res.status === 404) return null;
  const brand = await parseResponse<BrsBrand>(res, "Failed to fetch BRS brand");
  await cacheBrsBrand(brand, sessionBrandId);
  return brand;
}
