import type { PartnerBrand } from "@/features/partners";
import { openDB } from "@/lib/db";

const STORE = "partner_brands";

export async function cachePartnerBrand(brand: PartnerBrand): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(brand);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function cachePartnerBrands(brands: PartnerBrand[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    brands.forEach((b) => store.put(b));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listCachedPartnerBrands(): Promise<PartnerBrand[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as PartnerBrand[]);
    req.onerror = () => reject(req.error);
  });
}

// Scan all records to find by partner_id (no index needed this way)
export async function getCachedPartnerBrandsByPartnerID(partnerId: string): Promise<PartnerBrand[]> {
  const all = await listCachedPartnerBrands();
  return all.filter((b) => b.partner_id === partnerId);
}

export async function deleteCachedPartnerBrandByID(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteCachedPartnerBrandsByPartnerID(partnerId: string): Promise<void> {
  const existing = await getCachedPartnerBrandsByPartnerID(partnerId);
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    existing.forEach((b) => store.delete(b.id));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteCachedPartnerBrands(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
