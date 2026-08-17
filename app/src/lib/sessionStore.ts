// Persistence here is best-effort: state lives in React first, and sessionStorage
// only carries it across the reload Android forces on a backgrounded PWA. A
// failed write therefore costs the user nothing until they reload — which is
// exactly why they have to be told it happened.
let hasWarned = false

export function writeSession(key: string, value: unknown): boolean {
  try {
    sessionStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    console.warn(`[sessionStore] Could not persist ${key}:`, e)
    return false
  }
}

export function removeSession(key: string): boolean {
  try {
    sessionStorage.removeItem(key)
    return true
  } catch (e) {
    console.warn(`[sessionStore] Could not clear ${key}:`, e)
    return false
  }
}

// The form persists on every keystroke, so a broken sessionStorage would raise
// one toast per character. The first failure is the whole message.
export function claimPersistenceWarning(): boolean {
  if (hasWarned) return false
  hasWarned = true
  return true
}

/** Test seam: the once-flag is module state and would otherwise leak between cases. */
export function resetPersistenceWarning(): void {
  hasWarned = false
}
