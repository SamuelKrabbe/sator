import { useEffect, useState } from 'react'
import { useAuth } from '@/features/auth'
import { listHistory } from '../storage/historyStorage'
import { subscribeHistory } from '../storage/historyEvents'
import type { HistoryEntry } from '../types'

const NO_ENTRIES: HistoryEntry[] = []

// Reads on mount, on any history write and when the brand changes; the storage prunes
// as it reads, so what comes back is already what the user may see.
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

  // Another brand's rows must never flash while its own are still loading.
  const current = loaded && loaded.brandId === brandId ? loaded : null
  // loadedAt is the clock the day groups are drawn against, so rendering never reads one.
  return {
    entries: current?.entries ?? NO_ENTRIES,
    loading: Boolean(brandId) && enabled && current === null,
    loadedAt: current?.loadedAt ?? 0,
  }
}
