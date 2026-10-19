const listeners = new Set<() => void>()

// The provider is mounted once at the root, far from the dialogs that queue a record.
export function subscribeNegotiationFlush(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function requestNegotiationFlush(): void {
  listeners.forEach((listener) => listener())
}
