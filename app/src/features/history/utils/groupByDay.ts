import { dateTimeFormat } from '@/utils/formatting'
import type { HistoryEntry } from '../types'

export interface DayGroup {
  label: string
  entries: HistoryEntry[]
}

const startOfDay = (time: number) => {
  const date = new Date(time)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

// Local calendar days, not 24-hour windows: an entry from 00:30 belongs to today even
// though it is more than a day older than one from 23:50 yesterday.
export function groupByDay(
  entries: HistoryEntry[],
  now: number,
  locale: string,
  labels: { today: string; yesterday: string },
): DayGroup[] {
  const today = startOfDay(now)
  const yesterday = startOfDay(today - 1)
  const thisYear = new Date(now).getFullYear()
  const groups: DayGroup[] = []
  const indexByDay = new Map<number, DayGroup>()

  for (const entry of entries) {
    const day = startOfDay(entry.at)
    let group = indexByDay.get(day)
    if (!group) {
      const date = new Date(day)
      const label =
        day === today
          ? labels.today
          : day === yesterday
            ? labels.yesterday
            : dateTimeFormat(locale, {
                day: 'numeric',
                month: 'short',
                ...(date.getFullYear() === thisYear ? {} : { year: 'numeric' }),
              }).format(date)
      group = { label, entries: [] }
      indexByDay.set(day, group)
      groups.push(group)
    }
    group.entries.push(entry)
  }
  return groups
}
