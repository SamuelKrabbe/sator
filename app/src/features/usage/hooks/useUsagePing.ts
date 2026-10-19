import { useEffect } from 'react'
import { useAuth } from '@/features/auth'
import { sendUsagePing } from '../api/usage'

const DEVICE_KEY = 'usage-device-id'
const pingKey = (brandId: string) => `usage-ping:${brandId}`

// Held only when localStorage throws, so the ping still carries one id per session.
let sessionDeviceId: string | null = null
// A mount, a brand change and a visibility event can land together: one post per brand.
const inFlight = new Set<string>()

// The server stamps the Brasília day; gating on the device's own day lost late evenings west of it.
const brasiliaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' })

function deviceId(): string {
  try {
    const held = localStorage.getItem(DEVICE_KEY)
    if (held) return held
    const created = crypto.randomUUID()
    localStorage.setItem(DEVICE_KEY, created)
    return created
  } catch {
    sessionDeviceId ??= crypto.randomUUID()
    return sessionDeviceId
  }
}

function pingedOn(brandId: string): string | null {
  try {
    return localStorage.getItem(pingKey(brandId))
  } catch {
    return null
  }
}

async function ping(brandId: string): Promise<void> {
  if (navigator.onLine === false || inFlight.has(brandId)) return
  const today = brasiliaDay.format(new Date())
  if (pingedOn(brandId) === today) return

  inFlight.add(brandId)
  try {
    await sendUsagePing(deviceId())
    try {
      localStorage.setItem(pingKey(brandId), today)
    } catch {
      // Unwritable storage only means tomorrow's check cannot see today's ping.
    }
  } catch (error) {
    // Dropped on purpose: the next mount or resume tries again, and no seller sees it.
    console.warn('[usage] daily ping failed', error)
  } finally {
    inFlight.delete(brandId)
  }
}

// Best-effort and off the render path. Waits on `accepted`: the terms update dialog shows
// over a mounted app, and nothing is recorded until the current documents are agreed to.
export function useUsagePing(accepted: boolean): void {
  const { brand } = useAuth()
  const sessionBrandId = accepted ? brand?.id ?? '' : ''

  useEffect(() => {
    if (!sessionBrandId) return
    void ping(sessionBrandId)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void ping(sessionBrandId)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [sessionBrandId])
}
