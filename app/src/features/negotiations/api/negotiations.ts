import { API_BASE } from '@/lib/api'
import { fetchWithRefresh } from '@/features/auth'
import type { NegotiationPayload } from '../types'

/** 201 na inserção e 200 para um id que o servidor já tem: os dois significam "feito". */
export async function sendNegotiation(payload: NegotiationPayload): Promise<void> {
  await fetchWithRefresh<unknown>(`${API_BASE}/negotiations`, 'POST', payload)
}
