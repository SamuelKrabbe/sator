const listeners = new Set<() => void>()

/** O provider é montado uma vez na raiz, longe dos diálogos que enfileiram um registro. */
export function subscribeNegotiationFlush(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function requestNegotiationFlush(): void {
  listeners.forEach((listener) => listener())
}
