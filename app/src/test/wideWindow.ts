// O Chakra lê o breakpoint do matchMedia, então uma janela desktop é só um stub. Devolve
// quem desfaz, para o afterEach.
export function stubWideWindow(): () => void {
  const original = window.matchMedia
  window.matchMedia = ((query: string) => ({
    matches: /min-width/.test(query),
    media: query,
    onchange: null,
    addListener: () => { },
    removeListener: () => { },
    addEventListener: () => { },
    removeEventListener: () => { },
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
  return () => { window.matchMedia = original }
}
