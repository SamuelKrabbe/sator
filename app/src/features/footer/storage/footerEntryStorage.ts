import { openDB } from "@/lib/db";
import type { FooterEntry } from "../types";

const STORE = "footer_entries";

// Global rather than brand-scoped: every store shows the same footer entries.
export async function getAllFooterEntries(): Promise<FooterEntry[]> {
  const db = await openDB();
  const entries = await new Promise<FooterEntry[]>((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as FooterEntry[]);
    req.onerror = () => reject(req.error);
  });
  return entries.sort((a, b) => a.position - b.position);
}

// Clear and write in one transaction, or a read in between sees no footer entries and the
// footer flashes the bundled pair.
export async function replaceFooterEntries(entries: FooterEntry[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    store.clear();
    entries.forEach((c) => store.put(c));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
