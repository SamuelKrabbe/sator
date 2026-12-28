import 'fake-indexeddb/auto'
import '@testing-library/jest-dom'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// O focus trap do zag arma um timer de devolver foco na desmontagem que mata o worker se disparar
// após o fim do arquivo. Desmonta aqui: o hook posterior do Testing Library o rearmaria.
afterEach(async () => {
  cleanup()
  await new Promise((resolve) => setTimeout(resolve, 0))
})

// O cache do teste anterior aparecia antes da resposta do servidor: no CI, mais lento, o menu
// abria num card velho que sumia em seguida. openDB fecha a conexão no versionchange.
afterEach(async () => {
  const databases = await indexedDB.databases()
  await Promise.all(databases.map(({ name }) => new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name!)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
  })))
})

// Nenhum teste pode chegar à rede: uma rejeição que cai após o fim do arquivo fica sem tratamento
// e mata o worker. Um teste que precisa de resposta faz o próprio stub de fetch.
globalThis.fetch = (() =>
  Promise.resolve(
    new Response(JSON.stringify({ error: 'network disabled in tests' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    }),
  )) as typeof fetch

// O zag chama APIs de scroll, pointer-capture e ResizeObserver que o jsdom não tem. Mantido em
// sincronia com a cópia do app/ à mão: um ResizeObserver ausente matou um worker do CI.
if (typeof Element.prototype.scrollTo !== 'function') {
  Element.prototype.scrollTo = () => { }
}
if (typeof Element.prototype.hasPointerCapture !== 'function') {
  Element.prototype.hasPointerCapture = () => false
}
if (typeof Element.prototype.setPointerCapture !== 'function') {
  Element.prototype.setPointerCapture = () => { }
}
if (typeof Element.prototype.releasePointerCapture !== 'function') {
  Element.prototype.releasePointerCapture = () => { }
}
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() { }
    unobserve() { }
    disconnect() { }
  } as unknown as typeof ResizeObserver
}

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => { },
    removeListener: () => { },
    addEventListener: () => { },
    removeEventListener: () => { },
    dispatchEvent: () => false,
  }),
})
