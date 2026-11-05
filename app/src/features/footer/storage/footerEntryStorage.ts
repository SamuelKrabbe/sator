import { openDB } from "@/lib/db";
import type { FooterEntry } from "../types";

const STORE = "footer_entries";

/** Global, não por marca: todas as lojas mostram as mesmas entradas de rodapé. */
export async function getAllFooterEntries(): Promise<FooterEntry[]> {
  const db = await openDB();
  const entries = await new Promise<FooterEntry[]>((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as FooterEntry[]);
    req.onerror = () => reject(req.error);
  });
  return entries.sort((a, b) => a.position - b.position);
}

/**
 * Limpa e grava numa só transação, ou uma leitura no meio não vê entradas e o rodapé
 * pisca o par embutido.
 */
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
