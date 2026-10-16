import type { FeedbackPayload, QueuedFeedback } from "@/features/feedback";
import { openDB } from "@/lib/db";

const STORE = "feedback_queue";

export async function enqueueFeedback(payload: FeedbackPayload, sessionBrandId: string): Promise<void> {
  const db = await openDB();
  const item: QueuedFeedback = {
    ...payload,
    id: crypto.randomUUID(),
    queuedAt: new Date().toISOString(),
    sessionBrandId,
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getQueuedFeedback(): Promise<QueuedFeedback[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as QueuedFeedback[]);
    req.onerror = () => reject(req.error);
  });
}

export async function removeQueuedFeedback(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
