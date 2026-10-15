import { API_BASE, jsonFetch, parseResponse } from "@/lib/api";
import { withRefresh, SessionExpiredError } from "@/features/auth";
import { openDB } from "@/lib/db";
import type { BrsBrand } from "./types";

const ENDPOINT = `${API_BASE}/brs-brand`;
const STORE = "brs_brand";

// Not exported: the cache also records the fetching brand so a fallback read can
// refuse another session's data.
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

// The resolved brand is a function of the session's licence, so a flip makes the
// cached copy answer for the wrong brand.
export async function deleteCachedBrsBrand(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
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
    brand_logo_plate: cached.brand_logo_plate,
  };
}

// 404 means no BRS brand configured, which the UI renders as a state. Offline falls
// back to this session's own cached brand.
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
