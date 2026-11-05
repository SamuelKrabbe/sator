// Melhor esforço: o sessionStorage só leva estado através do reload forçado do Android,
// então uma escrita falha não custa nada até lá; por isso o usuário tem de ser avisado.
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

// O formulário persiste a cada tecla, então um sessionStorage quebrado daria um toast
// por caractere. A primeira falha já é a mensagem inteira.
export function claimPersistenceWarning(): boolean {
  if (hasWarned) return false
  hasWarned = true
  return true
}

/** Ponto de teste: a flag de uma vez é estado de módulo e vazaria entre os casos. */
export function resetPersistenceWarning(): void {
  hasWarned = false
}
