import type { CultivarDetailsResponse, CultivarResponse } from "../types";
import { openDB } from "@/lib/db";

const CULTIVARS = "cultivars";
const DETAILS = "cultivar_details";

/**
 * Uma transação para o domínio inteiro: limpar cada store sozinho deixava uma janela em que
 * uma leitura concorrente, o efeito de detalhes ou um relatório, não via cultivar nenhuma.
 */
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
