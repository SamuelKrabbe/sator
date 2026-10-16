import { API_BASE, jsonFetch, parseResponse } from "@/lib/api";
import { withRefresh } from "@/features/auth";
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

// Resolved BRS standards mean nothing outside the session that fetched them, so
// logout clears this store like the plain one.
export async function deleteAllBrsStandards(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Another brand's cache is no cache at all — treat the mismatch as a miss. Exported
// so the caller can paint from cache before the network answers.
export async function getCachedBrsStandards(sessionBrandId: string): Promise<StandardWithPms[]> {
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

// Network only: the caller already holds the cached list and is the one that knows
// whether falling back to it is right. The licence a copy was resolved under can
// change, which is what the session_refresh frame exists to announce.
// isCurrent is asked once the response is in: a session that ended mid-flight must
// not write its rows over the next one's.
export async function getBrsStandards(
  sessionBrandId: string,
  isCurrent: () => boolean,
): Promise<StandardWithPms[]> {
  const res = await withRefresh(() => jsonFetch(ENDPOINT, "GET"));
  // No default BRS brand configured: an empty dropdown that falls through to
  // the "Other" custom-PMS option, not an error state.
  if (res.status === 404) return [];
  const standards = await parseResponse<StandardWithPms[]>(res, "Failed to fetch BRS standards");
  if (isCurrent()) await cacheBrsStandards(standards, sessionBrandId);
  return standards;
}
