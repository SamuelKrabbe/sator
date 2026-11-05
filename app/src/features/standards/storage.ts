import type { StandardWithPms } from "@/features/standards";
import { openDB } from "@/lib/db";

const STORE = "standards";

// Não exportado: cada linha também registra a marca que buscou, para uma leitura
// poder recusar dados de outra sessão.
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

/** Cache de outra marca não é cache: a divergência conta como miss. */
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

/**
 * Limpa e grava numa transação só: um clear que commita sozinho abre uma janela em que
 * uma leitura concorrente vê uma marca sem padrões.
 */
export async function replaceAllStandards(standards: StandardWithPms[], sessionBrandId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    store.clear();
    standards.forEach((s) => store.put({ ...s, sessionBrandId } satisfies CachedStandard));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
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
