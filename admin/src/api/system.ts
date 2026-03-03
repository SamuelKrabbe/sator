import { fetchWithRefresh } from "@/api/auth";
import { API_BASE } from "@/api/config";
import type { TransferOwnershipRequest, TransferOwnershipResponse } from "@/types/system";

// Protected

export async function transferOwnership(data: TransferOwnershipRequest): Promise<TransferOwnershipResponse> {
  return fetchWithRefresh<TransferOwnershipResponse>(`${API_BASE}/system/transfer-ownership`, "PATCH", data);
}

