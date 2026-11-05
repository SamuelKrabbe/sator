import { useEffect } from 'react'
import { useAuth } from '@/features/auth'
import { sendUsagePing } from '../api/usage'

const DEVICE_KEY = 'usage-device-id'
const pingKey = (brandId: string) => `usage-ping:${brandId}`

// Usado só quando o localStorage lança, para o ping ainda levar um id por sessão.
let sessionDeviceId: string | null = null
// Mount, troca de marca e evento de visibilidade podem chegar juntos: um post por marca.
const inFlight = new Set<string>()

// O servidor carimba o dia de Brasília; usar o dia do aparelho perdia o fim da noite a oeste.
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
      // Storage sem escrita só faz a checagem de amanhã não ver o ping de hoje.
    }
  } catch (error) {
    // Descartado de propósito: o próximo mount ou retorno tenta de novo, e nenhum vendedor vê.
    console.warn('[usage] daily ping failed', error)
  } finally {
    inFlight.delete(brandId)
  }
}

/**
 * Best-effort e fora do caminho de render. Espera `accepted`: o diálogo de atualização dos
 * termos aparece sobre o app montado, e nada é registrado antes do aceite dos documentos atuais.
 */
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
