import { openDB } from "@/lib/db";
import type { Credit } from "../types";

const STORE = "credits";

// Global rather than brand-scoped: every store shows the same credits.
export async function getAllCredits(): Promise<Credit[]> {
  const db = await openDB();
  const credits = await new Promise<Credit[]>((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as Credit[]);
    req.onerror = () => reject(req.error);
  });
  return credits.sort((a, b) => a.position - b.position);
}

// Clear and write in one transaction, or a read in between sees no credits and the
// footer flashes the bundled pair.
export async function replaceCredits(credits: Credit[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    store.clear();
    credits.forEach((c) => store.put(c));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
