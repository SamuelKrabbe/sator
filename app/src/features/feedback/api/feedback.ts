import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";
import type { FeedbackPayload } from "@/features/feedback";

export async function sendFeedback(payload: FeedbackPayload): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/feedback`, "POST", payload);
}
