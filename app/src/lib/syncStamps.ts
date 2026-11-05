// localStorage, não IndexedDB: o cabeçalho lê a idade de forma síncrona com os stores
// talvez ainda fechados, e perdê-la só custa a meia frase "atualizado em".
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
    // Carimbos de outra marca são descartados, senão o mais antigo dos dois poderia ser dela.
    const base: Stamps = held?.brandId === sessionBrandId ? held : { brandId: sessionBrandId }
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...base, [kind]: at }))
  } catch (err) {
    console.warn('[syncStamps] Could not store the sync stamp:', err)
  }
}

// O header Date é quando o servidor respondeu, e uma resposta em cache o mantém: a página
// não distingue isso de uma nova, e "agora" faria dado velho passar por novo.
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
