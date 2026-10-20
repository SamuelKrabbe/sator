// localStorage, not IndexedDB: the age is read synchronously by the header while the
// stores may not be open yet, and losing it costs only the "updated at" half-sentence.
const STORAGE_KEY = 'sator-sync-stamps'

export type SyncKind = 'cultivars' | 'standards'

interface Stamps {
  brandId: string
  cultivars?: number
  standards?: number
}

function readStamps(): Stamps | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Stamps
    return typeof parsed?.brandId === 'string' ? parsed : null
  } catch (err) {
    console.warn('[syncStamps] Could not read the sync stamps:', err)
    return null
  }
}

export function stampSync(kind: SyncKind, sessionBrandId: string, at: number = Date.now()): void {
  if (!sessionBrandId) return
  try {
    const held = readStamps()
    // Another brand's stamps are dropped, or the older of the two could be theirs.
    const base: Stamps = held?.brandId === sessionBrandId ? held : { brandId: sessionBrandId }
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...base, [kind]: at }))
  } catch (err) {
    console.warn('[syncStamps] Could not store the sync stamp:', err)
  }
}

// The Date header is when the server answered, which a cached answer keeps: the page
// cannot tell that from a fresh one, and "now" would pass old data off as new.
export function servedAt(res: Response): number {
  const now = Date.now()
  const parsed = Date.parse(res.headers.get('Date') ?? '')
  return Number.isNaN(parsed) ? now : Math.min(parsed, now)
}

export function readDataAge(sessionBrandId: string): number | null {
  const stamps = readStamps()
  if (!stamps || stamps.brandId !== sessionBrandId) return null
  if (typeof stamps.cultivars !== 'number' || typeof stamps.standards !== 'number') return null
  return Math.min(stamps.cultivars, stamps.standards)
}

export function clearSyncStamps(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch (err) {
    console.warn('[syncStamps] Could not clear the sync stamps:', err)
  }
}
