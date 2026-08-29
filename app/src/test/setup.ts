/// <reference types="node" />
import 'fake-indexeddb/auto'
import '@testing-library/jest-dom'

// No test may reach the network. Left unstubbed, provider bootstraps fetched
// VITE_API_BASE for real — api.example.com.br on CI, and localhost:8080 (a live
// dev API) here. A rejection landing after its file finished is an unhandled
// rejection, which Node turns into an uncaughtException and takes the worker
// down with: "Worker exited unexpectedly", one file short of the total.
// A test that needs a response stubs fetch itself.
globalThis.fetch = (() =>
  Promise.resolve(
    new Response(JSON.stringify({ error: 'network disabled in tests' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    }),
  )) as typeof fetch

// jsdom reports en-US, so without this pin every test renders English instead of
// the pt-BR default real users get.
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

// Zag syncs the PIN input on a microtask outside act(), which can throw against a
// stale element after unmount. Narrowly matched so other errors still fail.
process.on('uncaughtException', (err) => {
  const isZagPinInputSyncNoise =
    err instanceof TypeError &&
    err.message.includes("setting 'value'") &&
    err.stack?.includes('@zag-js/pin-input')
  if (!isZagPinInputSyncNoise) throw err
})

// jsdom ships no IntersectionObserver; components that watch an element cross the
// fold would otherwise throw on mount rather than fail on behaviour.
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
