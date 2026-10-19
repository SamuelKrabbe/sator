import { API_BASE } from '@/lib/api'
import { fetchWithRefresh } from '@/features/auth'

export async function sendUsagePing(deviceId: string): Promise<void> {
  await fetchWithRefresh<unknown>(`${API_BASE}/usage/ping`, 'POST', { device_id: deviceId })
}
