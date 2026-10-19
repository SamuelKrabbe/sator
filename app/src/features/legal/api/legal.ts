declare const __LEGAL_HASH__: string;

import { API_BASE } from "@/lib/api";
// By path, not the auth barrel: ProtectedRoute imports the legal barrel, and
// going through the auth barrel would close that into an import cycle.
import { fetchWithRefresh } from "@/features/auth/api/auth";

export async function recordLegalAcceptance(documentVersion: string): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/legal/acceptance`, "POST", {
    document_version: documentVersion,
    document_hash: __LEGAL_HASH__,
  });
}
