import { useEffect, useState } from 'react'
import { useAuth } from '@/features/auth'
import { listHistory } from '../storage/historyStorage'
import { subscribeHistory } from '../storage/historyEvents'
import type { HistoryEntry } from '../types'

const NO_ENTRIES: HistoryEntry[] = []

/**
 * Lê na montagem, a cada escrita no histórico e na troca de marca; o storage poda ao ler,
 * então o que volta já é o que o usuário pode ver.
 */
export function useHistoryEntries({ enabled = true }: { enabled?: boolean } = {}): { entries: HistoryEntry[]; loading: boolean; loadedAt: number } {
  const { brand } = useAuth()
  const brandId = brand?.id
  const [loaded, setLoaded] = useState<{ brandId: string; entries: HistoryEntry[]; loadedAt: number } | null>(null)

  useEffect(() => {
    if (!brandId || !enabled) return
    let cancelled = false
    const load = () => {
      listHistory(brandId).then(
        (entries) => { if (!cancelled) setLoaded({ brandId, entries, loadedAt: Date.now() }) },
        (error: unknown) => console.warn('[history] could not read the history', error),
      )
    }
    load()
    const unsubscribe = subscribeHistory(load)
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [brandId, enabled])

  // As linhas de outra marca nunca podem piscar enquanto as desta ainda carregam.
  const current = loaded && loaded.brandId === brandId ? loaded : null
  // loadedAt é o relógio contra o qual os grupos de dia são desenhados, para o render nunca ler um.
  return {
    entries: current?.entries ?? NO_ENTRIES,
    loading: Boolean(brandId) && enabled && current === null,
    loadedAt: current?.loadedAt ?? 0,
  }
}
