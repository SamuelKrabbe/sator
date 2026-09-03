import 'fake-indexeddb/auto'
import '@testing-library/jest-dom'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// Unmounting a dialog schedules a return-focus timer inside zag's focus trap. Left
// pending when a file ends, it fires against a torn-down document and kills the
// worker, blamed on whichever file was running. Unmount here rather than leaving it
// to Testing Library's own hook, which runs after this one and would re-arm it.
afterEach(async () => {
  cleanup()
  await new Promise((resolve) => setTimeout(resolve, 0))
})

// No test may reach the network. Left unstubbed, provider bootstraps fetch
// VITE_API_BASE for real, and a rejection landing after its file finished is an
// unhandled rejection — which Node turns into an uncaughtException and takes the
// whole worker down with. A test that needs a response stubs fetch itself.
globalThis.fetch = (() =>
  Promise.resolve(
    new Response(JSON.stringify({ error: 'network disabled in tests' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    }),
  )) as typeof fetch

// zag calls scroll, pointer-capture and ResizeObserver APIs jsdom lacks. Kept in
// step with app/'s copy by hand — it was missing ResizeObserver, and that killed a
// CI worker from a rAF that outlived its test.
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
