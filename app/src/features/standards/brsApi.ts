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

/**
 * Padrões BRS resolvidos não valem fora da sessão que os buscou, então o logout
 * limpa este store como o comum.
 */
export async function deleteAllBrsStandards(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Cache de outra marca não é cache: a divergência conta como miss. Exportado para
 * quem chama pintar do cache antes de a rede responder.
 */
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

/**
 * Só rede: quem chama tem o cache e decide o fallback. isCurrent é consultado com a
 * resposta em mãos, para uma sessão encerrada no meio do voo não gravar nada.
 */
export async function getBrsStandards(
  sessionBrandId: string,
  isCurrent: () => boolean,
): Promise<StandardWithPms[]> {
  const res = await withRefresh(() => jsonFetch(ENDPOINT, "GET"));
  // Sem marca BRS padrão configurada: dropdown vazio que cai na opção "Outro" de PMS
  // customizado, não um estado de erro.
  if (res.status === 404) return [];
  const standards = await parseResponse<StandardWithPms[]>(res, "Failed to fetch BRS standards");
  if (isCurrent()) await cacheBrsStandards(standards, sessionBrandId);
  return standards;
}
