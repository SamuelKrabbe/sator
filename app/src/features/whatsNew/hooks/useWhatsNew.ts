import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useLanguage } from '@/i18n'
import { CHANGELOG } from '../changelog'
import { isUnseen, subscribeWhatsNew, writeSeen } from '../storage'

export interface WhatsNewEntry {
  id: string
  date: string
  items: string[]
}

const NEWEST_ID = CHANGELOG[0]?.id ?? ''

export function useWhatsNew() {
  const { language } = useLanguage()
  const hasUnseen = useSyncExternalStore(subscribeWhatsNew, () => NEWEST_ID !== '' && isUnseen(NEWEST_ID))
  const entries = useMemo<WhatsNewEntry[]>(
    () => CHANGELOG.map((entry) => ({ id: entry.id, date: entry.date, items: entry.items[language] })),
    [language],
  )
  const markSeen = useCallback(() => {
    if (NEWEST_ID) writeSeen(NEWEST_ID)
  }, [])

  return { entries, hasUnseen, markSeen }
}
