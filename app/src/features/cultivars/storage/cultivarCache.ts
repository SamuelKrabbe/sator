import type { CultivarDetailsResponse, CultivarResponse } from "../types";
import { openDB } from "@/lib/db";

const CULTIVARS = "cultivars";
const DETAILS = "cultivar_details";

// The whole domain swaps in one transaction: clearing each store on its own left a
// window where a concurrent read — the details effect, or a report being built —
// saw no cultivars at all.
export async function replaceCultivarCache(
  cultivars: CultivarResponse[],
  details: CultivarDetailsResponse[]
): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([CULTIVARS, DETAILS], "readwrite");

    const cultivarStore = tx.objectStore(CULTIVARS);
    cultivarStore.clear();
    cultivars.forEach((c) => cultivarStore.put(c));

    const detailsStore = tx.objectStore(DETAILS);
    detailsStore.clear();
    details.forEach((d) => detailsStore.put(d));

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
