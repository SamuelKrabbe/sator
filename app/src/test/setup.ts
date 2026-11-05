/// <reference types="node" />
import 'fake-indexeddb/auto'
import '@testing-library/jest-dom'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// O focus trap do zag arma um timer de devolver foco no unmount que mata o worker se disparar
// depois do fim do arquivo. Desmonta aqui: o hook posterior do Testing Library o rearmaria.
afterEach(async () => {
  cleanup()
  await new Promise((resolve) => setTimeout(resolve, 0))
})

// Nenhum teste pode chegar à rede: uma rejeição após o fim do arquivo fica sem handler e
// mata o worker. Um teste que precisa de resposta faz o próprio stub de fetch.
globalThis.fetch = (() =>
  Promise.resolve(
    new Response(JSON.stringify({ error: 'network disabled in tests' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    }),
  )) as typeof fetch

// O popper do zag roda autoUpdate num rAF que pode sobreviver ao teste, e o jsdom não tem
// ResizeObserver: o throw vira rejeição sem handler e worker morto.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() { }
    unobserve() { }
    disconnect() { }
  } as unknown as typeof ResizeObserver
}
if (typeof Element.prototype.scrollTo !== 'function') {
  Element.prototype.scrollTo = () => { }
}
// Todo foco de NumericField adia um scrollIntoView em 300ms. No runner mais lento do CI ele
// dispara no meio do arquivo, lança de um Timeout solto e mata o worker: vermelho desde 2026-08-15.
if (typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = () => { }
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

// O jsdom diz en-US; sem fixar, todo teste renderiza em inglês em vez do padrão pt-BR
// dos usuários reais.
Object.defineProperty(window.navigator, 'language', {
    writable: true,
    configurable: true,
    value: 'pt-BR',
})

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

// O zag sincroniza o input de PIN num microtask fora do act(), que pode lançar contra um
// elemento velho após o unmount. Casamento estreito para outros erros ainda falharem.
process.on('uncaughtException', (err) => {
  const isZagPinInputSyncNoise =
    err instanceof TypeError &&
    err.message.includes("setting 'value'") &&
    err.stack?.includes('@zag-js/pin-input')
  if (!isZagPinInputSyncNoise) throw err
})

// O jsdom não tem IntersectionObserver; componentes que observam um elemento cruzar a
// dobra lançariam no mount em vez de falhar pelo comportamento.
class NoopIntersectionObserver {
  observe() { }
  unobserve() { }
  disconnect() { }
  takeRecords() { return [] }
  root = null
  rootMargin = ''
  thresholds = []
}
Object.defineProperty(window, 'IntersectionObserver', {
  writable: true,
  configurable: true,
  value: NoopIntersectionObserver,
})
globalThis.IntersectionObserver = NoopIntersectionObserver as unknown as typeof IntersectionObserver
