import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";
import type { TransferOwnershipRequest, TransferOwnershipResponse } from "@/features/system";

const ENDPOINT = `${API_BASE}/system`;

// Protected

export async function transferOwnership(data: TransferOwnershipRequest): Promise<TransferOwnershipResponse> {
  return fetchWithRefresh<TransferOwnershipResponse>(`${ENDPOINT}/transfer-ownership`, "PATCH", data);
}

export async function acknowledgeOwnership(): Promise<void> {
  return fetchWithRefresh<void>(`${ENDPOINT}/acknowledge-ownership`, "POST");
}

