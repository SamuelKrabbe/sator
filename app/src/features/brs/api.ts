import { API_BASE, jsonFetch, parseResponse } from "@/lib/api";
import { withRefresh, SessionExpiredError } from "@/features/auth";
import { openDB } from "@/lib/db";
import type { BrsBrand } from "./types";

const ENDPOINT = `${API_BASE}/brs-brand`;
const STORE = "brs_brand";

// Não exportado: o cache também registra a marca que buscou, para uma leitura de
// fallback recusar dados de outra sessão.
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

/**
 * A marca resolvida depende da licença da sessão, então uma troca faz a cópia em
 * cache responder pela marca errada.
 */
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

  // Cache gravado pela marca de outra sessão vale tanto quanto nenhum: dados velhos
  // de outra marca nunca podem aparecer aqui.
  if (!cached || cached.sessionBrandId !== sessionBrandId) return null;

  return {
    id: cached.id,
    name: cached.name,
    partner_logo_image_id: cached.partner_logo_image_id,
    brand_logo_image_id: cached.brand_logo_image_id,
  };
}

/**
 * 404 significa marca BRS não configurada, que a UI mostra como estado. Offline cai
 * no cache da própria sessão.
 */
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
