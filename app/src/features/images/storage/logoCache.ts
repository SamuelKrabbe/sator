import { openDB } from "@/lib/db";

const STORE = "logo_images";

// Keyed by image id: the API content-addresses images, so the bytes for an id never
// change. sessionBrandId only keeps one brand's artwork from outliving its session
// into another's. Raw bytes rather than a Blob: IndexedDB's Blob support has been
// unreliable on Safari, an ArrayBuffer clones everywhere.
interface CachedLogo {
  id: string;
  bytes: ArrayBuffer;
  type: string;
  sessionBrandId: string;
}

function readBytes(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

// Bumped on every clear so a fetch that started before sign-out can tell its bytes
// are no longer wanted.
let epoch = 0;

export function getLogoEpoch(): number {
  return epoch;
}

export async function getCachedLogo(id: string, sessionBrandId: string): Promise<Blob | null> {
  const db = await openDB();
  const cached = await new Promise<CachedLogo | undefined>((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result as CachedLogo | undefined);
    req.onerror = () => reject(req.error);
  });

  if (!cached || cached.sessionBrandId !== sessionBrandId) return null;
  return new Blob([cached.bytes], { type: cached.type });
}

// startedAt is the epoch the caller read before its fetch. Checked again after the
// awaits below, immediately before the transaction, so a clear that committed in
// between is not followed by a put of the old session's bytes.
export async function saveLogo(id: string, blob: Blob, sessionBrandId: string, startedAt: number): Promise<void> {
  const bytes = await readBytes(blob);
  const db = await openDB();
  if (epoch !== startedAt) return;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({ id, bytes, type: blob.type, sessionBrandId } satisfies CachedLogo);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteAllLogos(): Promise<void> {
  epoch += 1;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
