declare const __LEGAL_HASH__: string;

import { API_BASE } from "@/lib/api";
// Por caminho, não pelo barrel de auth: ProtectedRoute importa o barrel de legal, e
// passar pelo barrel de auth fecharia um ciclo de imports.
import { fetchWithRefresh } from "@/features/auth/api/auth";

export async function recordLegalAcceptance(documentVersion: string): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/legal/acceptance`, "POST", {
    document_version: documentVersion,
    document_hash: __LEGAL_HASH__,
  });
}
