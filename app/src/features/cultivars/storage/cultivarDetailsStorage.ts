import type { CultivarDetailsResponse } from "@/features/cultivars";
import { openDB } from "@/lib/db";

const STORE = "cultivar_details";

export async function saveCultivarDetails(details: CultivarDetailsResponse): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(details);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllCultivarDetails(): Promise<CultivarDetailsResponse[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as CultivarDetailsResponse[]);
    req.onerror = () => reject(req.error);
  });
}

/** Busca pelo `id` do registro de detalhes, não pelo cultivar_id. */
export async function getCultivarDetailsByID(id: string): Promise<CultivarDetailsResponse | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(id);
    req.onsuccess = () => resolve((req.result as CultivarDetailsResponse) ?? null);
    req.onerror = () => reject(req.error);
  });
}

/** Varre todos os registros, o que dispensa um índice por cultivar_id. */
export async function getCultivarDetailsByCultivarID(
  cultivarId: string
): Promise<CultivarDetailsResponse | null> {
  const all = await getAllCultivarDetails();
  return all.find((d) => d.cultivar_id === cultivarId) ?? null;
}

export async function deleteCultivarDetails(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteAllCultivarDetails(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
