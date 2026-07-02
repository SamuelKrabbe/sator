import { fetchWithRefresh } from "@/features/auth/api";
import { API_BASE } from "@/lib/api";
import type { TransferOwnershipRequest, TransferOwnershipResponse } from "@/features/system/types";

const ENDPOINT = `${API_BASE}/system`;

// Protected

export async function transferOwnership(data: TransferOwnershipRequest): Promise<TransferOwnershipResponse> {
  return fetchWithRefresh<TransferOwnershipResponse>(`${ENDPOINT}/transfer-ownership`, "PATCH", data);
}

