import { fetchWithRefresh } from "@/features/auth/api";
import { API_BASE } from "@/lib/api";
import type { TransferOwnershipRequest, TransferOwnershipResponse } from "@/features/system/types";

// Protected

export async function transferOwnership(data: TransferOwnershipRequest): Promise<TransferOwnershipResponse> {
  return fetchWithRefresh<TransferOwnershipResponse>(`${API_BASE}/system/transfer-ownership`, "PATCH", data);
}

