const listeners = new Set<() => void>()

export function subscribeHistory(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function notifyHistoryChanged(): void {
  listeners.forEach((listener) => listener())
}
