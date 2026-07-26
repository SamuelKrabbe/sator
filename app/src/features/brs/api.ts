import { API_BASE, jsonFetch, parseResponse } from "@/lib/api";
import { withRefresh, SessionExpiredError } from "@/features/auth";
import { openDB } from "@/lib/db";
import type { BrsBrand } from "./types";

const ENDPOINT = `${API_BASE}/brs-brand`;
const STORE = "brs_brand";

async function cacheBrsBrand(brand: BrsBrand): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    store.clear();
    store.put(brand);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getCachedBrsBrand(): Promise<BrsBrand | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result as BrsBrand[])[0] ?? null);
    req.onerror = () => reject(req.error);
  });
}

// Protected. Returns null on 404 ("no BRS brand configured yet"), which the
// UI renders as a state rather than treating as an error. On network failure
// (e.g. offline), falls back to whatever brand is cached from the last
// successful fetch.
export async function getBrsBrand(): Promise<BrsBrand | null> {
  let res: Response;
  try {
    res = await withRefresh(() => jsonFetch(ENDPOINT, "GET"));
  } catch (e) {
    if (e instanceof SessionExpiredError) throw e;
    return getCachedBrsBrand();
  }
  if (res.status === 404) return null;
  const brand = await parseResponse<BrsBrand>(res, "Failed to fetch BRS brand");
  await cacheBrsBrand(brand);
  return brand;
}
