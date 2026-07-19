import type { CultivarDetailsResponse } from "@/features/cultivars";
import { openDB } from "@/lib/db";

const STORE = "cultivar_details";

export async function cacheCultivarDetails(details: CultivarDetailsResponse): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(details);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listCachedCultivarDetails(): Promise<CultivarDetailsResponse[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as CultivarDetailsResponse[]);
    req.onerror = () => reject(req.error);
  });
}

// Keyed by `id` (the details record id), but you'll often want to look up by cultivar_id.
// This gets the details record whose `id` matches directly.
export async function getCachedCultivarDetailsByID(id: string): Promise<CultivarDetailsResponse | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(id);
    req.onsuccess = () => resolve((req.result as CultivarDetailsResponse) ?? null);
    req.onerror = () => reject(req.error);
  });
}

// Scan all records to find by cultivar_id (no index needed this way)
export async function getCachedCultivarDetailsByCultivarID(
  cultivarId: string
): Promise<CultivarDetailsResponse | null> {
  const all = await listCachedCultivarDetails();
  return all.find((d) => d.cultivar_id === cultivarId) ?? null;
}

export async function deleteCachedCultivarDetailsByID(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteCachedCultivarDetails(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
