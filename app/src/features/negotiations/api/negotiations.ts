import { API_BASE } from '@/lib/api'
import { fetchWithRefresh } from '@/features/auth'
import type { NegotiationPayload } from '../types'

// 201 on insert and 200 for an id the server already holds: both mean "done".
export async function sendNegotiation(payload: NegotiationPayload): Promise<void> {
  await fetchWithRefresh<unknown>(`${API_BASE}/negotiations`, 'POST', payload)
}
